// One road with everything beside it, built from a road file (roads/*.js). Freed as a whole when another road is loaded.
import * as THREE from 'three';
import { Course } from './course.js';
import { Plan } from './plan.js';
import { Kits } from './kits.js';
import { roadMesh, sideMesh, boardMesh, wireMesh, windowTo } from './meshes.js';
import { groundPicture, wallPicture } from './pictures.js';
import { model, image, picture, sent, ahead } from './files.js';
import * as SH from './shaders.js';
import { V3, clamp } from './util.js';
import { Life } from './life.js';

const TWO = { side: THREE.DoubleSide }, BEAMS = 6, BIRDS = 24;
export const ADD = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor }, OVER = { ...ADD, blendDst: THREE.OneMinusSrcAlphaFactor };
export const material = (light, vs, fs, uniforms = {}, options = {}, defines = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: SH.AIR + SH.LAY + vs, fragmentShader: SH.AIR + fs, uniforms: { ...light.U, ...uniforms }, defines, ...options });

// how far each kind is drawn, how far it is mirrored; everything else: 1500 m and 240 m
const NEAR = { setB: 50, tree: 92, blockC: 104 };                 // metres up to which the full body of a thing is drawn (left out: 130): chairs and trees are small, their simple bodies do from there on; blockC is the heaviest house
const RANGE = { lamp: 420, mast: 380, tree: 300, vent: 160, setA: 230, setB: 200, setC: 260, setD: 200, lantern: 300, cushion: 400, startgate: 500, gantry: 700, sign: 800, viaduct: 900, span: 900, train: 1200, pylon: 1e5, gate: 1600, portal: 1300, drone: 900 }, WET = { sign: 620, pylon: 620, gate: 620, setA: 120, setB: 90, setC: 120, setD: 90, tree: 140, vent: 60, lantern: 160 };

/** What a road file (roads/*.js) may export. Needed: road, build. Everything else is optional; see dev/race-to-sunrise/NOTES.md.
 *  road      plain numbers: shape, walls, light           build(plan)     what stands beside it
 *  pictures  { name: file }, more pictures than its skies: place.pictures.name in more(), see once() in files.js
 *  alive(place) -> move(t, h, s)                          uniforms()      own numbers for its shaders
 *  BASE(course)  ground or sea, one big disc              SURFACE, SIDE, PROP, SKY   GLSL for own materials (see shaders.js)
 *  before() -> promise    what the road unpacks itself before build(); after(): let go of it, the road stands
 *  more(place, tools)   own meshes: terrain, waves, waterfalls */
export class Place {
  /** The names of all files a road needs. */
  static files(file) { return [file.road.props].flat().concat(file.road.skies, Object.values(file.pictures || {})); }
  /** env: { world, light, painter (Picture), shared (pictures made once), assets }. file: the module of a road. progress: called with 0..1. */
  static async load(env, file, progress) {
    ahead(Place.files(file).map((n) => env.assets + n)).catch(() => {}); // all files come at the same time, whatever is unpacked first
    const many = [file.road.props].flat(), parts = [Promise.all(many.map((f) => model(env.assets + f))).then((L) => (L.length === 1 ? L[0] : { geo: Object.assign({}, ...L.map((m) => m.geo)), extras: Object.assign({}, ...L.map((m) => m.extras)), dispose() { for (const m of L) m.dispose(); } })), Promise.all(Object.entries(file.pictures || {}).map(async ([k, n]) => [k, await image(env.assets + n)])).then(Object.fromEntries)], all = parts.length + file.road.skies.length + 1; let done = 0; const step = () => progress(++done / all); for (const p of parts) p.then(step);
    // The road is built first, with skies that have no picture yet; only then the pictures are unpacked (4 to 6.5 MB each) and go to the graphics chip one after the other. Both at once is the moment that needs the most memory.
    const [props, pictures] = await Promise.all([...parts, file.before?.()]), skies = file.road.skies.map(() => picture(null, true)), place = new Place(env, file, props, skies, pictures); file.after?.(); step();
    const get = (i) => { const p = i < skies.length ? image(env.assets + file.road.skies[i]) : null; p?.catch(() => {}); return p; }; let next = get(0); for (const [i, t] of skies.entries()) { t.image = await next; next = get(i + 1); t.needsUpdate = true; env.painter.renderer.initTexture(t); step(); } return place;
  }

  constructor({ world, light, painter, shared }, file, props, skies, pictures = {}) {
    const road = this.road = file.road, plain = this.plain = new Course(road.forward || road), course = this.course = road.forward ? plain.reversed(road) : plain, bin = this.bin = [], keep = (x) => { bin.push(x); return x; }, mat = (...a) => keep(material(light, ...a)), meshes = this.meshes = []; this.light = light; this.props = props; this.pictures = pictures; this.first = painter.first;
    const put = (...a) => { const o = world.put(...a); meshes.push(o); return o; }; this.world = world; light.use(road, course); const U = this.U = file.uniforms?.() || {}, R = light.R;
    const plan = new Plan(plain, road.seed), turn = this.turn = road.forward ? plain.turn : null; file.build(plan); if (turn !== null) plan.turnRound(turn); this.steam = plan.steam;
    light.skies = skies.map((s) => keep(s)); this.ground = groundPicture(course, plan.lights); keep(this.ground.tex); this.wall = keep(wallPicture(painter, course, plan.lights, { windows: road.windows, tunnel: road.light.tunnel || [1e9, 1e9] }));
    light.U.uClouds.value = light.skies[0]; light.U.uGround.value = this.ground.tex; light.U.uWall.value = this.wall.texture;

    // --- many of a kind
    const kits = this.kits = world.kits = new Kits({ put }, keep, turn), unit = keep(new THREE.BoxGeometry(1, 1, 1)), { list } = plan; this.signal = { value: 0 }; const pu = { uSigns: { value: shared.signs }, uRooms: { value: shared.rooms }, uSignal: this.signal };
    const skins = {}, skin = (geo, f) => { let a = false, b = false; for (const m of geo.attributes.aMat.array) { if (m === 5) a = true; else if (m > 30 && m < 50) b = true; } return (skins[`${f}${a}${b}`] ||= mat(SH.PROP_VS, SH.propFS(file.PROP), { ...pu, ...U, uFacade: { value: shared.facades[f] } }, {}, a ? (b ? { FACADES: 1, ROOMS: 1 } : { FACADES: 1 }) : { ROOMS: 1 })); }, signs = mat(SH.SIGN_VS, SH.SIGN_FS, { uSigns: { value: shared.signs } }), pattern = { tower2: 2, tower3: 1, tower5: 3, tower6: 1 };
    for (const k in list) {
      const tower = k.startsWith('tower'), geo = k === 'sign' ? unit : props.geo[k]; if (!geo) throw new Error(`${road.props} has no "${k}"`);
      kits.add(k, geo, k === 'sign' ? signs : skin(geo, tower ? pattern[k] ?? 0 : 0), list[k], { range: road.ranges?.[k] ?? RANGE[k] ?? (k.startsWith('block') || k === 'arcade' ? 640 : 1500), order: tower ? 3 : 2, wet: WET[k] ?? (tower ? 620 : 240), far: props.geo[k + '_far'], farFrom: NEAR[k] ?? 130 });
    }
    const p = new V3(), haloGeo = keep(new THREE.PlaneGeometry(2, 2)); haloGeo.boundingSphere = new THREE.Sphere(new V3(), 1);
    kits.add('halo', haloGeo, mat(SH.HALO_VS, SH.HALO_FS, {}, ADD), plan.halos.map(({ s, lat, h, col, size, k }) => {
      const a = plain.row(s, {}); plain.place(s, clamp(lat, -a.hw - 6, a.hw + 6), 0, p); return { x: a.x + Math.cos(a.th) * lat, y: p.y + h, z: a.z + Math.sin(a.th) * lat, yaw: 0, sx: size, sy: 1, sz: 1, base: p.y, col: col.clone().multiplyScalar(k * 2.2), seed: Math.abs(s * 0.377) % 1, s, lat, dir: 1, street: 0, r: size };
    }), { range: 520, order: 12 });

    // --- long meshes
    const rooms = { uRooms: { value: shared.rooms } }, side = mat(SH.SIDE_VS, SH.sideFS({ tunnel: road.light.tunnel || [0, 0] }, file.SIDE), { ...rooms, ...U }, TWO), long = (m) => { sent(keep(m.g)); return m; };
    this.long = [[long(roadMesh(course)), 1500], [long(sideMesh(course)), 1300]]; if (road.boards?.length) this.long.push([long(boardMesh(course)), 900]); this.wires = plan.wires.length ? long(wireMesh(plan.wires)) : null;
    this.cars = { uCars: { value: Array.from({ length: SH.CARS }, () => new THREE.Vector4(0, -9999, 0, 1)) }, uCarK: { value: Array.from({ length: SH.CARS }, () => new THREE.Vector4()) }, uGlow: { value: new V3() }, uGlowAt: { value: new THREE.Vector4(0, 0, 0, 0.1) }, uDisc: { value: new THREE.Vector4(0, 0, 0, 0) }, uUnder: { value: new V3() }, uNear: { value: 1 } };
    this.asphalt = put(this.long[0][0].g, mat(SH.ROAD_VS, SH.roadFS(road, file.SURFACE), { ...R, ...this.cars, ...U }, TWO), 4, false); this.walls = put(this.long[1][0].g, side, 1); if (this.long[2]) this.boards = put(this.long[2][0].g, side, 1);
    this.pixel = { value: 0.001 }; if (this.wires) this.wireM = put(this.wires.g, mat(SH.WIRE_VS, SH.WIRE_FS, { uPixel: this.pixel }, { ...OVER, ...TWO }), 10);
    this.base = file.BASE ? put(keep(new THREE.CircleGeometry(8800, 48).rotateX(-Math.PI / 2)), mat('out vec3 vP; void main() { vP = position + vec3(uCam.x, 0., uCam.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); vH = 1.; }', file.BASE(plain), { ...R, ...U }, TWO), 6, false) : null;
    this.sky = put(keep(new THREE.SphereGeometry(100, 48, 32)), mat(SH.SKY_VS, SH.skyFS(file.SKY), U, { side: THREE.DoubleSide, depthWrite: false }), 9);

    // --- search lights and birds: any road may use them
    const cone = keep(new THREE.CylinderGeometry(0.04, 1, 1, 24, 1, true)); cone.translate(0, -0.5, 0); const many = (geo, n, names) => { const g = keep(new THREE.InstancedBufferGeometry()); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); for (const [k, w] of names) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * w), w).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; return g; };
    this.beams = put(many(cone, BEAMS, [['iA', 4], ['iB', 4]]), mat(SH.CONE_VS, SH.CONE_FS, {}, { ...ADD, side: THREE.DoubleSide }), 13, false);
    const wing = keep(new THREE.BufferGeometry()); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.34, .16, .01, -.02, 0, 0, .30, -.16, .01, -.02, .52, .02, -.10, .50, .01, .12, .14, 0, .14, -.52, .02, -.10, -.50, .01, .12, -.14, 0, .14, 1, 0, .16, -1, 0, .16], 3)); wing.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 6, 3, 8, 7, 3, 9, 8, 4, 10, 5, 7, 8, 11]);
    this.birds = []; this.flock = put(many(wing, BIRDS, [['iA', 4], ['iB', 2]]), mat(SH.BIRD_VS, SH.BIRD_FS, {}, TWO), 2, true); this.flock.visible = false; this.beams.visible = false;
    file.more?.(this, { THREE, put, keep, material: mat, long: (m, reach) => { this.long.push([long(m), reach]); return m; }, uniforms: { ...R, ...U }, shared, plan });                    // long(): a mesh with rows [metre, index], drawn only around the camera
    this.life = new Life(this, { put, keep });
    for (const k in props.geo) sent(props.geo[k]);                 // everybody has taken from them what he needs
    this.move = file.alive?.(this) || (() => {}); this.moved = { x: 0, z: 0 }; light.U.uWrap.value.set(0, 0, 0);
  }
  /** One search light: number, from where, towards which point, how long, how wide at its end. */
  beam(i, x, y, z, to, length, width) { const g = this.beams.geometry, A = g.attributes.iA, B = g.attributes.iB; A.setXYZW(i, x, y, z, length); B.setXYZW(i, to.x - x, to.y - y, to.z - z, width); A.needsUpdate = B.needsUpdate = true; if (i >= g.instanceCount) g.instanceCount = i + 1; }

  /** t: clock, h: seconds passed, s: metre of the car. */
  update(t, h, s) {
    this.move(t, h, this.turn === null ? s : this.turn - s); const n = this.birds.length; if (!n || !this.flock.visible) return; const g = this.flock.geometry, A = g.attributes.iA, B = g.attributes.iB;
    for (let i = 0; i < n; i++) { const b = this.birds[i]; A.setXYZW(i, b.x, b.y, b.z, b.yaw); B.setXY(i, b.size, b.phase); } A.needsUpdate = B.needsUpdate = true; g.instanceCount = n;
  }
  /** Only the stretch the camera can see. at: metre of the camera, back: metres behind it. even: what lies behind is drawn as far and as fine as what lies ahead, for cameras that look back (otherwise all of it within `back` metres). */
  window(cam, dir, planes, at, back, { stretch, close, even = false }) {
    const { road, kits } = this, tunnel = road.light.tunnel, inside = tunnel && at > tunnel[0] + 40 && at < tunnel[1] - 160; for (const [m, reach] of this.long) windowTo(m, at - back, at + reach * Math.max(1, stretch * 0.8)); if (this.wires) windowTo(this.wires, at - (back > 60 ? back * 2 : 60), at + 900 * stretch);
    for (let i = 0; i < 2; i++) kits.planes[i].copy(planes[i]); kits.stretch = stretch; kits.close = close; kits.even = even; kits.cull(cam.position, dir, at, back, tunnel); this.sky.visible = !inside; if (this.base) this.base.visible = !inside && at > (road.base?.from ?? -1e9) && at < (road.base?.to ?? 1e9) && !(road.base?.gap && at > road.base.gap[0] && at < road.base.gap[1]);
    if (this.boards) this.boards.visible = this.boards.geometry.drawRange.count > 0; if (this.wires) this.wireM.visible = this.wires.g.drawRange.count > 0 && !inside;
  }
  /** The car went back by some metres of the endless last stretch: far things move back too, and patterns hide the step. Returns how far the world moved. */
  wrap(metres) {
    const th = this.course.th(this.road.loop.at + 1), dx = -Math.sin(th) * metres, dz = Math.cos(th) * metres, w = this.light.U.uWrap.value; w.x += metres; w.y -= dx; w.z -= dz; for (const K of this.kits.all) for (let i = 0; i < K.n; i++) { const q = K.items[i]; if (q.s === null) { q.x += dx; q.z += dz; this.kits.write(K, i); } } this.moved.x += dx; this.moved.z += dz; return [dx, dz];
  }
  /** Everything back to where it stood when the road was built. */
  unwrap() { const { x, z } = this.moved; this.light.U.uWrap.value.set(0, 0, 0); if (!x && !z) return; for (const K of this.kits.all) for (let i = 0; i < K.n; i++) { const q = K.items[i]; if (q.s === null) { q.x -= x; q.z -= z; this.kits.write(K, i); } } this.moved.x = this.moved.z = 0; }
  dispose() { for (const m of this.meshes) this.world.take(m); for (const x of this.bin) x.dispose?.(); this.props.dispose(); this.world.kits = null; }
}
