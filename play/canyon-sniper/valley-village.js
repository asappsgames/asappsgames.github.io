// What people built in the drowned valley: village, dam, levers. One material for all of it (numbers in dev/canyon-sniper/valley/stuff.py), so everything grows the same green film under the old water line, shines where the lake
// has just been, and lights its windows at the blue hour. What never moves is joined into a few meshes; everything that moves (levers, gates, bell, cock, cranes, warning lamps, barrels) is one mesh of numbered pieces: one draw for all. The levers: a wheel with a lamp and a board beside it. Green and falling water on the board: the sluice stands open. Red and a bar across: shut.
import * as THREE from 'three';
import { TAU, clamp, damp, f1, lerp, sstep } from './core.js';
import { ENV } from './metal.js';
import { EMPTY, FAST_GLSL, FULL, HIGH, LOW, damZ } from './valley-lake.js';
import { WET_GLSL } from './valley-land.js';
import { PREMUL } from './fx.js';

const VS = /* glsl */`
    uniform vec4 uQ; uniform float uUs; in vec4 aN, aC; in vec2 aU; out vec3 vP, vN, vL, vO; out vec3 vC; out vec2 vU;
    void main() { vec3 p = position * uQ.w + uQ.xyz; vL = p; vO = aN.xyz; vC = aC.rgb; vU = aU * uUs; vec4 w = modelMatrix * vec4(p, 1.); vP = w.xyz; vN = mat3(modelMatrix) * aN.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
/** the same for numbered pieces: aC.a is the number, uAt place and size, uTurn how it stands, uGlowP its lamp (rgb) and the state of its board */
const VS_PIECES = /* glsl */`
    uniform vec4 uAt[PIECES], uTurn[PIECES], uGlowP[PIECES]; in vec4 aN, aC; in vec2 aU; out vec3 vP, vN, vL, vO; out vec3 vC; out vec2 vU; flat out vec4 vLamp; flat out float vSign;
    vec3 turn(vec4 q, vec3 v) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
    void main() { int i = int(aC.a * 255. + .5); vec4 a = uAt[i], q = uTurn[i], g = uGlowP[i]; vL = position; vO = aN.xyz; vC = aC.rgb; vU = aU; vP = turn(q, position * a.w) + a.xyz; vN = turn(q, aN.xyz); vLamp = vec4(g.rgb, step(.055, max(g.r, max(g.g, g.b)))); vSign = g.w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
const FS = ENV + WET_GLSL + FAST_GLSL + /* glsl */`
    uniform float uRain, uNight, uCrack; uniform vec4 uSign, uClock;
#ifdef PIECES
    flat in vec4 vLamp; flat in float vSign;
#define uLampC vLamp
#define SIGN vSign
#else
    uniform vec4 uLampC;
#define SIGN uSign.x
#endif
    uniform vec3 uDark;   // uLampC: colour and strength of the lamp of this thing. SIGN: 0 shut .. 1 open. uClock: angles of the hands. uDark: windows go out beyond this circle (x, z, radius)
    in vec3 vP, vN, vL, vO, vC; in vec2 vU;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float box(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
    void main() {
      if (drowned(vP) > 4.6 && int(vC.g * 16.) != 4 && int(vC.g * 16.) != 15) { o = vec4(haze(vec3(0.), vP), 1.); return; }      // panes and lamps shine through any water
      vec3 G = normalize(vN), V = uCam - vP; float D = length(V), px = D * uPix; V /= D; if (dot(G, V) < 0.) G = -G;
      int m = int(vC.g * 16.); float ao = vC.r, tint = vC.b, metal = 0., rough = .75, film = 1., glow = 0.; vec3 N = G, alb = vec3(.4), add = vec3(0.);
      vec3 T = abs(vO.y) > .98 ? vec3(1., 0., 0.) : normalize(cross(vec3(0., 1., 0.), vO)), B = cross(vO, T); vec2 q = vec2(dot(vL, T), dot(vL, B)); if (abs(vO.y) > .98) q = vL.xz;
      vec4 a = texture(uNoise, q / 6.3 + tint * 7.), b = texture(uNoise, q / 1.7 + tint * 3.), c = texture(uNoise, vec2(q.x / 2.9, q.y / 17.) + tint * 5.); float f1_ = 1. - smoothstep(.05, .32, px), f2_ = 1. - smoothstep(.02, .11, px), line = 1.;
      if (m == 0) {   // plaster, once whitewashed: rain has drawn it
        alb = tint < .15 ? vec3(.74, .70, .62) : tint < .3 ? vec3(.70, .52, .27) : tint < .5 ? vec3(.68, .43, .35) : tint < .7 ? vec3(.46, .53, .60) : vec3(.55, .60, .47); alb *= .74 + .22 * a.r + .20 * b.r * f2_; alb = mix(alb, alb * vec3(.55, .50, .42), smoothstep(.52, .70, c.r) * .6); float bare = smoothstep(.62, .68, a.r * .7 + b.r * .3); alb = mix(alb, vec3(.33, .24, .18), bare * .8); N = normalize(G + (T * (a.b - .5) + B * (a.a - .5)) * .12);
      } else if (m == 1) {   // tiles, row over row
        vec2 u = vec2(q.x / .46, q.y / .62); float row = floor(u.y); u.x += mod(row, 2.) * .5; float t = fract(u.y), x = fract(u.x), id = hash(vec2(floor(u.x), row)); line = mix(1., smoothstep(.0, .16, t) * (.62 + .38 * smoothstep(.0, .14, min(x, 1. - x))), f1_);
        alb = mix(vec3(.31, .115, .062), vec3(.135, .135, .150), smoothstep(.35, .75, tint)); alb *= (.70 + .55 * mix(.5, id, f1_)) * (.72 + .5 * a.r); alb = mix(alb, vec3(.105, .125, .045), smoothstep(.50, .66, a.r * .5 + c.g * .5) * .75); N = normalize(G + B * (t - .5) * .5 * f1_); rough = .6;
      } else if (m == 2) { alb = mix(vec3(.085, .055, .036), vec3(.20, .125, .070), tint) * (.6 + .8 * texture(uNoise, vec2(q.x * 1.9, q.y * .16) + tint * 9.).r); rough = .8; }
      else if (m == 3 || m == 13) {   // cut stone; the dam in great blocks, with chalk that has run out of its joints
        vec2 s = m == 3 ? vec2(1.5, .72) : vec2(5.6, 2.7); if (m == 13) q = vec2(atan(vP.x, vP.z + 1320.) * 458., vP.y);
        vec2 u = q / s; float row = floor(u.y); u.x += hash(vec2(row, 3.)) * 3.; vec2 e = min(fract(u), 1. - fract(u)) * s; float id = hash(floor(u)), far = m == 3 ? f1_ : 1. - smoothstep(.25, 1.6, px), j = smoothstep(m == 3 ? .015 : .05, m == 3 ? .05 : .16, min(e.x, e.y)); line = mix(1., .55 + .45 * j, far);
        alb = (m == 3 ? vec3(.44, .415, .37) : vec3(.40, .392, .365)) * (.80 + .32 * mix(.5, id, far)) * (.68 + .50 * a.r + .18 * b.r * f2_); N = normalize(G + (T * (a.b - .5) + B * (a.a - .5)) * .25 + (T * (b.b - .5) + B * (b.a - .5)) * .30 * f2_);
        if (m == 13) { float r1 = texture(uNoise, vec2(q.x / 9., q.y / 74.)).r, r2 = texture(uNoise, vec2(q.x / 3.3, q.y / 51. + .4)).r; alb = mix(alb, vec3(.085, .088, .085), smoothstep(.50, .66, r1 * .7 + r2 * .3) * .72); alb = mix(alb, vec3(.62, .61, .57), smoothstep(.60, .70, r1 * .3 + r2 * .7) * .5);
          if (uCrack > 0.) { vec2 k = vec2(q.x + 88., q.y - 440.); float w = (texture(uNoise, vec2(k.y / 31., .3)).r - .5) * 26. + (texture(uNoise, vec2(k.y / 7., .7)).r - .5) * 7., g = abs(k.x - w * smoothstep(0., 16., abs(k.y))), l = uCrack * 40.; g = min(g, abs(k.x + w * .8 + k.y * .7) + step(k.y, 2.) * 99.); g = min(g, abs(k.x - w * .6 + k.y * .9) + step(-3., k.y) * 99.); float open_ = smoothstep(l, l * .5, length(k)) * (.12 + uCrack * .75); line *= 1. - .92 * smoothstep(open_ + .25 + px * .5, open_, g); } }
      } else if (m == 4) {   // panes: black by day. At the blue hour somebody is at home, under the water too
        float id = hash(floor(vP.xz * .4) + floor(vP.y * .35)), on = uNight * step(.24, id) * smoothstep(uDark.z + 6., uDark.z, distance(vP.xz, uDark.xy)); alb = vec3(.020, .026, .030); rough = .12; film = .35; glow = on; add = mix(vec3(1.9, .86, .24), vec3(2.2, 1.35, .55), id) * on * (.75 + .25 * sin(uTime * (.7 + id) + id * 40.)) * 1.7;
      } else if (m == 5) { float rib = abs(fract(atan(vO.x, vO.z) * 2.5) - .5); alb = mix(vec3(.16, .40, .34), vec3(.30, .55, .46), a.r * .6 + c.r * .5) * (.70 + .5 * b.r); alb = mix(alb, vec3(.17, .10, .06), smoothstep(.58, .74, c.r) * .7); rough = .55; }
      else if (m == 6) { alb = vec3(1., .70, .23) * (.8 + .3 * a.r); metal = 1.; rough = .22 + .2 * b.r; film = .25; }
      else if (m == 7) { alb = mix(vec3(.085, .092, .10), vec3(.20, .21, .215), tint) * (.75 + .5 * b.r); float rust = smoothstep(.50, .66, a.r * .55 + c.r * .45); alb = mix(alb, vec3(.27, .105, .040) * (.6 + .8 * b.r), rust * .8); metal = .7 * (1. - rust); rough = mix(.42, .85, rust); film = .7; }
      else if (m == 8) {   // cobbles
        vec2 u = vL.xz / .62; float row = floor(u.y); u.x += mod(row, 2.) * .5; vec2 e = fract(u) - .5; float id = hash(vec2(floor(u.x), row)), r = length(e * vec2(1., 1.1)); line = mix(1., smoothstep(.56, .40, r) * .55 + .45, f1_); alb = mix(vec3(.21, .20, .185), vec3(.36, .335, .30), mix(.5, id, f1_)) * (.7 + .5 * a.r); N = normalize(G + (T * e.x + B * e.y) * .5 * f1_); film = .55; rough = .6;
      } else if (m == 9) {   // the clock: gold on blue
        float r = length(vU), g = atan(vU.x, vU.y), k = abs(fract(g / 6.2832 * 12. + .5) - .5) / 12. * 6.2832 * r; alb = mix(vec3(.035, .070, .15), vec3(.05, .10, .20), a.r); float mark = step(.70, r) * step(r, .90) * step(k, .035) + step(.93, r); vec2 h1 = vec2(cos(uClock.x), sin(uClock.x)), h2 = vec2(cos(uClock.y), sin(uClock.y)), u = vU.yx;
        mark = max(mark, step(abs(dot(u, vec2(-h1.y, h1.x))), .055) * step(0., dot(u, h1)) * step(r, .52)); mark = max(mark, step(abs(dot(u, vec2(-h2.y, h2.x))), .035) * step(0., dot(u, h2)) * step(r, .80)); mark = max(mark, step(r, .09)); alb = mix(alb, vec3(1., .72, .25), mark); metal = mark; rough = .3; film = .2; add = vec3(1.4, .9, .35) * mark * uNight * .6;
      } else if (m == 10) {   // the scale on the church tower: a red and a white band for every four metres, the four heights of the lake in gold
        float y = vP.y - ${f1(EMPTY)}, k = floor(y / 4.); alb = mod(k, 2.) < .5 ? vec3(.80, .78, .72) : vec3(.70, .055, .035); float tick = step(fract(y), .16) * step(.30, abs(fract((q.x + 40.) / 3.1) - .5) + .08); alb = mix(alb, vec3(.03), tick * f1_); film = .12; rough = .35;
        for (int i = 0; i < 4; i++) { float e = abs(vP.y - (i == 0 ? ${f1(HIGH)} : i == 1 ? ${f1(FULL)} : i == 2 ? ${f1(LOW)} : ${f1(EMPTY)})); if (e < .62) { alb = vec3(1., .70, .20); metal = .8; rough = .25; } else if (e < .85) alb = vec3(.02); }
        add = alb * .10 * (1. - metal) + alb * uNight * .16;
      } else if (m == 12) { alb = mix(vec3(.30, .29, .27), vec3(.52, .50, .46), tint) * (.6 + .7 * texture(uNoise, vL.xz * .7 + vL.y * .13).r); }
      else if (m == 14) {   // the board beside the lever
        vec2 u = vU; float o_ = SIGN, e = box(u, vec2(.96, .94)); vec3 blue = vec3(.030, .115, .28), white = vec3(.86, .88, .86); alb = blue; alb = mix(alb, white, step(abs(e + .07), .045));
        float w = 0.; for (float i = -1.; i < 2.; i++) { vec2 k = u - vec2(i * .46, mix(-.36, 0., o_)); w = max(w, step(abs(k.x - .07 * sin(k.y * 7. + uTime * 3. * o_)), .075) * step(abs(k.y), mix(.26, .62, o_))); } alb = mix(alb, white, w); float bar = step(abs(u.y - .18), .13) * step(abs(u.x), .80); alb = mix(alb, vec3(.80, .06, .04), bar * step(o_, .5)); rough = .3; film = 0.; add = alb * (.22 + .5 * uNight);
      } else if (m == 15) { glow = 1.; alb = vec3(.9); film = 0.; add = uLampC.rgb * uLampC.a * (.75 + .5 * max(dot(G, V), 0.)); if (uLampC.a < .05) alb = vec3(.30, .31, .30); rough = .15; }
      float wet = max(wetted(alb, vP, G, film), uRain * (.30 + .35 * max(G.y, 0.) + .2 * smoothstep(.5, .7, c.r))), froth = abs(vP.y - uLake.x) < .85 + px ? smoothstep(.55 + px, .0, abs(vP.y - uLake.x - (texture(uNoise, vP.xz * .19 + uTime * .05).r - .5) * .5)) * (1. - smoothstep(.2, .9, px) * .5) : 0.;
      // while it falls, water runs down whatever it has left
      float pour = 0.; if (uSign.w > .004 && vP.y > uLake.x && vP.y < uLake.x + 14.) { pour = smoothstep(.50, .70, texture(uNoise, vec2((vP.x + vP.z) * .33, vP.y * .035 + uTime * .55)).r) * smoothstep(14., 1., vP.y - uLake.x) * uSign.w; wet = max(wet, pour); }
      alb *= line; rough = mix(rough, .16, wet * .8); metal *= 1. - .3 * wet; gF0 = .045; if (m == 4 || m == 15 || m == 10 || m == 14) metal = min(metal, .8);
      float sh = dot(N, uSun) > 0. ? (FAR_SUN(px) ? sunFast(vP, G) : sunAt(vP, G, 1.)) * cloudShade(vP) : 0.; vec3 col = surface(N, V, alb, metal, rough, ao, sh, vP) + alb * bang(vP, N) + add; col = mix(col, vec3(.72, .78, .78) * (uAmbSky * .9 + uSunCol * (.08 + .3 * sh)), froth * .55 + pour * .35);
      if (glow > .5 && vP.y < uLake.x) col += add * 1.2;      // light carries through water
      o = vec4(haze(col, vP), 1.);
    }`;

/** the same with only those materials that a thing is made of: half of the cost was the branches that nobody took */
const only = (fs, mask) => { const at = fs.indexOf('void main() {'); return fs.slice(0, at) + fs.slice(at).replace(/\bm (==|!=) (\d+)/g, (all, is, n) => mask >> n & 1 ? all : is === '==' ? 'false' : 'true').replace(/int\(vC\.g \* 16\.\) != (\d+)/g, (all, n) => mask >> n & 1 ? all : 'true'); };
/** which materials are in there */
const made = (...geos) => { let k = 0; for (const g of geos) { const a = g.attributes.aC.array; for (let i = 1; i < a.length; i += 4) k |= 1 << (a[i] >> 4); } return k; };

/** Sorts the triangles of a thing by their direction from the rifle (left to right, half degrees). What the rifle or its glass sees of it is then one piece of the list: from(a, b) = [first corner, how many] for the directions a..b */
function bySector(geo, eye) {
  const p = geo.attributes.position, q = geo.userData.q, I = geo.index.array, n = I.length / 3, az = new Float32Array(p.count), BINS = 720, bin = (a) => clamp(Math.floor((a / TAU + 0.5) * BINS), 0, BINS - 1);
  for (let i = 0; i < p.count; i++) az[i] = Math.atan2(p.getX(i) * q.w + q.x - eye.x, eye.z - p.getZ(i) * q.w - q.z);
  const lo = new Uint16Array(n), count = new Uint32Array(BINS + 1), far = new Int32Array(BINS).fill(-1);
  for (let i = 0; i < n; i++) { const a = az[I[i * 3]], b = az[I[i * 3 + 1]], c = az[I[i * 3 + 2]], l = Math.min(a, b, c), h = Math.max(a, b, c), round = h - l > 3, k = lo[i] = round ? 0 : bin(l); count[k + 1]++; far[k] = Math.max(far[k], round ? BINS - 1 : bin(h)); }
  for (let i = 0; i < BINS; i++) count[i + 1] += count[i];
  const at = count.slice(), old = I.slice(); for (let i = 0; i < n; i++) { const o = at[lo[i]]++ * 3; I[o] = old[i * 3]; I[o + 1] = old[i * 3 + 1]; I[o + 2] = old[i * 3 + 2]; }
  for (let i = 1; i < BINS; i++) far[i] = Math.max(far[i], far[i - 1]);      // how far to the right anything reaches that begins here or before
  return (a, b) => { const x = bin(a), y = bin(b); let i = 0; while (i < BINS && far[i] < x) i++; const s = count[Math.min(i, y + 1)]; return [s * 3, (count[y + 1] - s) * 3]; };
}

export function createVillage(core, own, G, { village, dam }, lake, { uRain }) {
  const { U, cam, tier, shadow } = core, { keep, shader } = own, M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), QT = new THREE.Quaternion(), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1), YUP = new THREE.Vector3(0, 1, 0), ZAX = new THREE.Vector3(0, 0, 1), XAX = new THREE.Vector3(1, 0, 0), J = village.js, K = dam.js;
  const look = { uRain, uNight: lake.uNight, uCrack: { value: 0 }, uClock: { value: new THREE.Vector4(1.1, 2.6, 0, 0) }, uDark: lake.uDark };
  const uniforms = { uQ: { value: new THREE.Vector4() }, uUs: { value: 1 }, uLampC: { value: new THREE.Vector4(1.9, 1.05, 0.38, 0) }, uSign: { value: new THREE.Vector4() }, ...look };
  const mats = {}, matOf = (kind, ...geos) => { const m = mats[kind] = shader({ side: THREE.DoubleSide, uniforms, vertexShader: VS, fragmentShader: only(FS, made(...geos)) }); return m; }, vg = village.geo;
  matOf('houses', vg.town0, vg.town1, vg.front, vg.mid_town, vg.mid_front); matOf('dam', dam.geo.dam0, dam.geo.dam1, dam.geo.mid_dam); for (const n of ['yard', 'orchard', 'church']) matOf(n, vg[n]);
  const list = [], street = new THREE.Vector4(1.9, 1.05, 0.38, 0.0), pour = { k: 0 };
  /** a thing of the village. o: at, turn (radians), glow (colour and strength), sign (open 0..1), r (reach of its ball) */
  const EYE = G.gun.EP, sectors = [], thing = (geo, o = {}, mat = mats.houses) => {
    let shape = geo; if (o.sector) { shape = keep(new THREE.BufferGeometry()); Object.assign(shape, { attributes: geo.attributes, index: o.index || geo.index, boundingSphere: geo.boundingSphere, boundingBox: geo.boundingBox, userData: { ...geo.userData }, name: geo.name }); shape.userData.sector = bySector(shape, EYE); }      // a list of corners of its own: the shadow is still thrown by all of it
    const m = new THREE.Mesh(shape, mat), u = m.userData = { glow: street, sign: 0, ...o };
    m.matrixAutoUpdate = m.matrixWorldAutoUpdate = m.frustumCulled = false;
    m.onBeforeRender = () => { uniforms.uQ.value.copy(m.geometry.userData.q); uniforms.uUs.value = m.geometry.userData.us || 1; uniforms.uLampC.value.copy(u.glow); uniforms.uSign.value.set(u.sign, 0, 0, pour.k); mat.uniformsNeedUpdate = true; };
    if (o.at) { m.matrix.compose(o.at, QT.setFromAxisAngle(YUP, o.turn || 0), S1); m.matrixWorld.copy(m.matrix); }
    u.ball = geo.boundingSphere.clone();
    own.group.add(m);
    list.push(m); if (o.sector) sectors.push(m);
    if (!o.quiet) { const c = own.shadowOf(shadow.caster(geo), o.moves ? 'moving' : 'still'); c.matrixWorldAutoUpdate = false; c.matrix.copy(m.matrix); c.matrixWorld.copy(m.matrix); u.caster = c; }
    return m;
  };
  /** one model as two things: first what is made of the given stuffs (few, on a large area), then the rest (many stuffs, tiny). Each gets a shader that knows only its own, which is a third cheaper together. Gives both */
  const inTwo = (geo, first, o) => {
    const C = geo.attributes.aC.array, I = geo.index.array, a = [], b = []; for (let i = 0; i < I.length; i += 3) (first >> (C[I[i] * 4 + 1] >> 4) & 1 ? a : b).push(I[i], I[i + 1], I[i + 2]); const all_ = made(geo), key = (k) => 'm' + k, of = (k) => mats[key(k)] || (mats[key(k)] = shader({ side: THREE.DoubleSide, uniforms, vertexShader: VS, fragmentShader: only(FS, k) }));
    return [[a, all_ & first], [b, all_ & ~first]].map(([l, k], i) => Object.assign(thing(geo, { ...o, quiet: o.quiet || i > 0, index: new THREE.BufferAttribute(new I.constructor(l), 1) }, of(k)), { name: geo.name + (i ? '_rest' : '') }));
  };
  const move = (m, at, q, s = S1) => { m.matrix.compose(at, q, s); m.matrixWorld.copy(m.matrix); const c = m.userData.caster; if (c) { c.matrix.copy(m.matrix); c.matrixWorld.copy(m.matrix); } };
  const parts = {}, top = (g) => { const a = g.attributes.position, q = g.userData.q; let y = -1e9; for (let i = 0; i < a.count; i++) y = Math.max(y, a.getY(i)); return y * q.w + q.y; };
  for (const n of ['church', 'town0', 'town1', 'yard', 'orchard', 'front']) { parts[n] = thing(village.geo[n], { quiet: /yard|orchard|front/.test(n), sector: n !== 'church' }, mats[n]); parts[n].userData.top = n === 'orchard' ? 0 : top(village.geo[n]); lake.sunk.push(parts[n]); }
  // phones see the houses from the ledge without what would be smaller than a dot; through the glass and in films the full ones stand there
  const FULL_ = ['town0', 'town1', 'front'], MID = [inTwo(village.geo.mid_town, 0b11011, { sector: true }), inTwo(village.geo.mid_front, 0b11011, { quiet: true, sector: true })], blur = (glass) => !glass && G.again && G.S.sc === 0.5, /* the blurred surroundings of the glass (drawWide in game.js) */ far_ = () => blur(0) || !tier.mirror && (/^(eye|intro|attract|quiet)$/.test(G.S.cam) || G.S.cam === 'film' && Math.hypot(cam.position.x - 10, cam.position.z + 430) > 200);
  for (const n of ['dam0', 'dam1']) parts[n] = thing(dam.geo[n], { sector: true }, mats.dam);
  const midDam = inTwo(dam.geo.mid_dam, 1 << 13, { sector: true }), damFar = () => blur(0) || !tier.mirror && cam.position.z - damZ(clamp(cam.position.x, -200, 200)) > 330;
  lake.plain.push([[parts.dam0, parts.dam1], midDam], [[parts.town0, parts.town1], MID[0]], [[parts.front], MID[1]]);
  /** on phones the simpler shapes throw the shadow: a point of that map is half a metre large */
  const casters = () => { const low = !tier.mirror; for (const n of ['dam0', 'dam1', 'town0', 'town1']) parts[n].userData.caster.visible = !low; midDam[0].userData.caster.visible = MID[0][0].userData.caster.visible = low; };
  casters();
  // the coarse shapes for the mirror of phones, all in one
  const all = (list) => {
    const n = list.reduce((k, g) => k + g.attributes.position.count, 0), t = list.reduce((k, g) => k + g.index.count, 0), P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint8Array(n * 4), T = new Float32Array(n * 2), I = new Uint16Array(t), g = keep(new THREE.BufferGeometry()); let o = 0, k = 0;
    list.forEach((s, id) => { const a = s.attributes, q = s.userData.q; for (let i = 0; i < a.position.count; i++) { const p = o + i; P[p * 3] = a.position.getX(i) * q.w + q.x; P[p * 3 + 1] = a.position.getY(i) * q.w + q.y; P[p * 3 + 2] = a.position.getZ(i) * q.w + q.z; for (let c = 0; c < 4; c++) { N[p * 4 + c] = a.aN.array[i * 4 + c]; C[p * 4 + c] = a.aC.array[i * 4 + c]; } if (s.piece != null) C[p * 4 + 3] = s.piece; if (a.aU) { T[p * 2] = a.aU.getX(i) * s.userData.us; T[p * 2 + 1] = a.aU.getY(i) * s.userData.us; } } for (const i of s.index.array) I[k++] = i + o; o += a.position.count; });
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('aU', new THREE.BufferAttribute(T, 2)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingBox(); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); g.userData = { q: new THREE.Vector4(0, 0, 0, 1), us: 1, tris: t / 3 };
    return g;
  };
  { const far = all([...Object.entries(village.geo).filter(([n]) => n.startsWith('far_')).map(([, g]) => g), dam.geo.far_dam]); lake.coarse(thing(far, { quiet: true }, matOf('mirror', far))); }
  // ---------------------------------------------------------------- what moves: numbered pieces. first: the ones that the mirror of a phone shows as well (lamps, what floats)
  const pieces = [], V0 = new THREE.Vector3(), piece = (geo, o = {}) => { const p = { piece: pieces.length, geo, at: new THREE.Vector3(), q: new THREE.Quaternion(), s: 1, userData: { glow: street, sign: 0, ...o } }; pieces.push(p); if (o.at) { p.at.copy(o.at); p.q.setFromAxisAngle(YUP, o.turn || 0); } return p; };
  const moveMesh = move, place_ = (p, at, q, s = S1) => { if (p.piece == null) return moveMesh(p, at, q, s); p.at.copy(at); p.q.copy(q); p.s = s.x; };
  // ---------------------------------------------------------------- where things are on the dam
  const on = (a, y, d = 0, out = new THREE.Vector3()) => { const t = a * Math.PI / 180; return out.set(Math.sin(t) * (K.rad + d), y, K.cz + Math.cos(t) * (K.rad + d)); };
  const warn = piece(dam.geo.warn, { at: V0, glow: new THREE.Vector4(2.6, 0.5, 0.08, 1) }), lampsOf = K.sluice.map(() => piece(dam.geo.lamp, { glow: new THREE.Vector4(1, 0, 0, 1) })), hat = parts.hat = piece(village.geo.hat, { at: new THREE.Vector3(...J.hat.slice(0, 3)), turn: J.hat[3] * Math.PI / 180 }), bell = piece(village.geo.bell, { at: new THREE.Vector3(...J.bell), turn: 0.12 });      // the tower of the town hall: c16 wears it
  // what floats: [name, x, z, turn, how far it wanders]
  const SWIM = [['buoy', 11, -113, 0, 0.5], ['buoy', -60, -236, 1, 0.5], ['buoy', 82, -258, 2, 0.5], ['boat', -1.5, -96, 0.5, 0.6], ['barrel', -19, -127, 0.3, 2], ['barrel', 15, -149, 1.9, 2.5], ['barrel', -35, -176, 2.4, 3], ['barrel', 52, -228, 0.8, 3], ['pew', 23, -119, 0.5, 2], ['pew', -9, -163, 2.2, 2.5], ['door', -25, -107, 0.9, 1.5], ['crate', 3, -139, 0.4, 2], ['trough', -43, -139, 1.1, 2], ['crate', 37, -188, 2.0, 2.5],
    /* and some for the picture behind the start screen */ ['buoy', -97, -268, 0.7, 0.5], ['boat', -84, -250, 2.1, 1.5], ['barrel', -112, -258, 0.6, 2], ['pew', -96, -302, 1.2, 2], ['door', -120, -286, 2.6, 2]];
  const swims = SWIM.map(([n, x, z, turn, r], i) => ({ n, x, z, turn, r, i, dx: 0, dz: 0, vx: 0, vz: 0, y: 408, a: 0, b: 0, ph: i * 1.7, m: piece(village.geo['fl_' + n], { glow: new THREE.Vector4(2.8, 1.5, 0.35, 1) }) })), mirrored = pieces.length;
  const cock = piece(village.geo.cock, { at: new THREE.Vector3(J.church[0], 383 + 85.4, J.church[2]) }), wheel = piece(village.geo.wheel, { at: new THREE.Vector3(...J.wheel.slice(0, 3)) });
  const hub = new THREE.Vector3(...J.wheel.slice(0, 3)), hubQ = new THREE.Quaternion().setFromAxisAngle(YUP, J.wheel[3] * Math.PI / 180);
  // the pointer that floats beside the scale: a red float with a golden arrow
  const RED = [3.2, 0.10, 0.05], GREEN = [0.12, 2.6, 0.55];
  const sluices = K.sluice.map((a, i) => {
    const t = a * Math.PI / 180, at = on(a, K.top + 10.4, 4.7).add(V.set(Math.cos(t), 0, -Math.sin(t)).multiplyScalar(-1.0)), q = new THREE.Quaternion().setFromAxisAngle(YUP, t), side = V.set(Math.cos(t), 0, -Math.sin(t)).clone();
    const o = { i, a, at, q, open: 0, goal: 0, spin: 0, v: 0, shine: 1, gate: piece(dam.geo.gate, { at: on(a, K.lip + 5, 0.2), turn: t }), wheel: piece(dam.geo.lever, { at, turn: t }), lamp: lampsOf[i], sign: piece(dam.geo.sign, { at: at.clone().addScaledVector(side, 16.4).setY(K.top + 7.6), turn: t }), mouth: on(a, K.lip + 4, 3) };
    o.lamp.at.copy(at); o.lamp.q.copy(q);
    o.set = (yes, now) => { o.goal = yes ? 1 : 0; if (now) { o.open = o.goal; o.v = 0; } };
    return o;
  });
  const drum = { m: piece(dam.geo.drum, { at: on(0, K.sill, 0.6) }), open: 0, goal: 0, at: on(0, K.sill + 8, 0) }, weight = { m: piece(dam.geo.weight, { at: on(0, K.top + 8.2, -1.0) }), at: on(0, K.top + 3.4, -1.0), swing: 0, fall: 0 };
  /** cranes of the gallery: c15 hangs its woodpeckers on them */
  const cranes = [-13.5, -5.6, 6.6, 13.5, 21.4].map((a) => Object.assign(piece(dam.geo.crane, { at: on(a, K.top + 5.2, 0.5), turn: a * Math.PI / 180 }), { a }));
  // all pieces in one mesh
  const PIECES = pieces.length, uAt = { value: pieces.map(() => new THREE.Vector4(0, -9999, 0, 0)) }, uTurn = { value: pieces.map(() => new THREE.Vector4(0, 0, 0, 1)) }, uGlowP = { value: pieces.map(() => new THREE.Vector4()) }, shapes = (of) => { const g = all(pieces.map((p) => Object.assign(Object.create(of(p.geo)), { piece: p.piece }))); g.userData.some = pieces.slice(0, mirrored).reduce((n, p) => n + of(p.geo).index.count, 0); return g; }, pieceGeo = shapes((g) => g), pieceMid = shapes((g) => dam.geo['mid_' + g.name] || g), pieceMat = shader({ defines: { PIECES }, side: THREE.DoubleSide, uniforms: { uSign: uniforms.uSign, ...look, uAt, uTurn, uGlowP }, vertexShader: VS_PIECES, fragmentShader: only(FS, made(pieceGeo)) }), works = own.add(new THREE.Mesh(pieceGeo, pieceMat));
  works.frustumCulled = false; works.userData.mirror = true; lake.partly.push(works); lake.swap.push({ m: works, g: pieceMid });
  const ROOFS = J.houses.map(([x, z, , w, , h]) => ({ x, z, y: 383 + h, r: w * 0.55 })).concat([{ x: J.church[0], z: J.church[2] - 22, y: 398, r: 9 }, { x: J.hall[0], z: J.hall[2], y: 396, r: 11 }, { x: J.chapel[0], z: J.chapel[2], y: 405, r: 6 }, { x: 74, z: -430, y: 389, r: 9 }]);
  lake.near = ROOFS;

  const EU = new THREE.Euler(), jets = createJets(own, K, look.uCrack, G, lake);
  // the church can be pulled over: tilt.v in radians, to the right, round its foot
  const tilt = { v: 0 }, foot = new THREE.Vector3(J.church[0], 383, J.church[2]), TQ = new THREE.Quaternion(), TV = new THREE.Vector3(), leaning = (p) => tilt.v ? p.sub(foot).applyQuaternion(TQ).add(foot) : p;
  /** the directions the picture shows: [from, to] as seen from the rifle; null when the camera is somewhere else or looks steeply up or down */
  const sector = (glass) => {
    if (cam.position.distanceTo(EYE) > 0.8) return null; const e = cam.matrixWorld.elements, flat = Math.hypot(e[8], e[10]), at = Math.atan2(-e[8], e[10]);
    if (glass) { const k = Math.sin(glass * 1.03) / flat; return k > 0.8 ? null : [at - Math.asin(k) - 0.026, at + Math.asin(k) + 0.026]; }
    let a = 9, b = -9; for (const x of [-1, 1]) for (const y of [-1, 0, 1]) { V.set(x, y, 0.5).unproject(cam).sub(cam.position); if (Math.hypot(V.x, V.z) < 0.35 * V.length()) return null; let d = Math.atan2(V.x, -V.z) - at; d -= TAU * Math.round(d / TAU); a = Math.min(a, d); b = Math.max(b, d); } return [at + a - 0.06, at + b + 0.06];
  };
  function step(w, wind) {
    TQ.setFromAxisAngle(ZAX, -tilt.v);
    if (tilt.v !== tilt.was) { tilt.was = tilt.v; moveMesh(parts.church, TV.copy(foot).applyQuaternion(TQ).negate().add(foot), TQ); }
    const time = U.uTime.value;
    for (const o of sluices) {
      o.open = damp(o.open, o.goal, 3.4, w);
      if (Math.abs(o.open - o.goal) < 0.002) o.open = o.goal;
      o.v = damp(o.v, (o.goal ? 1 : -1) * (Math.abs(o.goal - o.open) > 0.01 ? 9 : 0), 6, w);
      o.spin += o.v * w;
      o.shine = damp(o.shine, 1, 3, w);
      place_(o.wheel, o.at, Q.copy(o.q).multiply(QT.setFromAxisAngle(ZAX, o.spin)));
      const t = o.a * Math.PI / 180;
      place_(o.gate, V.set(Math.sin(t) * (K.rad + 0.2), K.lip + 5 + o.open * 10.6, K.cz + Math.cos(t) * (K.rad + 0.2)), o.q);
      const c = o.goal ? GREEN : RED, k = (0.80 + 0.35 * Math.sin(time * 2.6 + o.i)) * o.shine;
      o.lamp.userData.glow.set(c[0], c[1], c[2], k);
      o.sign.userData.sign = o.goal;
    }
    drum.open = damp(drum.open, drum.goal, 2.0, w);
    place_(drum.m, V.copy(drum.at).setY(K.sill - drum.open * 17), Q.identity());
    weight.swing = damp(weight.swing, 0.02, 0.4, w);
    place_(weight.m, V.set(0, K.top + 8.2 - weight.fall, K.cz + K.rad - 1.0), Q.setFromAxisAngle(XAX, weight.swing * Math.sin(time * 1.4)));
    pour.k = damp(pour.k, lake.fall < -0.4 ? 1 : 0, lake.fall < -0.4 ? 4 : 0.35, w);
    // the mill turns as long as water runs past it; the cock looks into the wind
    const drive = clamp(Math.abs(lake.fall) * 0.8, 0, 2.2) * sstep(-4, 1, lake.level - (hub.y - 5)) * Math.sign(-lake.fall || 1) + (lake.level < hub.y ? 0.35 : 0);
    wheel.userData.a = (wheel.userData.a || 0) + drive * w;
    place_(wheel, hub, Q.copy(hubQ).multiply(QT.setFromAxisAngle(XAX, wheel.userData.a)));
    place_(cock, leaning(V.set(J.church[0], 383 + 85.4, J.church[2])), Q.setFromAxisAngle(YUP, 0.5 + wind * 0.12 + 0.15 * Math.sin(time * 0.9)));
    const b = bell.userData;
    b.v = (b.v || 0) - (b.a || 0) * 5.2 * w; b.v *= Math.exp(-0.16 * w); b.a = (b.a || 0) + b.v * w;
    if (!b.free) place_(bell, leaning(V.set(...J.bell)), Q.setFromAxisAngle(YUP, 0.12).multiply(QT.setFromAxisAngle(XAX, b.a)));
    look.uClock.value.set(time / 7200 * TAU + 1.0, time / 600 * TAU + 2.2, 0, 0);
    // what floats rides on the rings and drifts a little; when the lake is gone it lies where it was, askew
    for (const o of swims) {
      const h = lake.at(o.x + o.dx, o.z + o.dz), g = lake.floor(o.x + o.dx, o.z + o.dz) + 0.35, dry = g > h, e = 1.6, sx = (lake.at(o.x + o.dx + e, o.z + o.dz) - lake.at(o.x + o.dx - e, o.z + o.dz)) / (2 * e), sz = (lake.at(o.x + o.dx, o.z + o.dz + e) - lake.at(o.x + o.dx, o.z + o.dz - e)) / (2 * e);
      if (!dry) { o.vx += (-sx * 5 + (Math.sin(time * 0.11 + o.ph) * o.r - o.dx) * 0.05) * w; o.vz += (-sz * 5 + (Math.cos(time * 0.09 + o.ph * 1.7) * o.r - o.dz) * 0.05) * w; o.vx *= Math.exp(-0.5 * w); o.vz *= Math.exp(-0.5 * w); o.dx += o.vx * w; o.dz += o.vz * w; }
      o.y = damp(o.y, Math.max(h, g), dry ? 12 : 4, w || 1); o.a = damp(o.a, dry ? 0.16 * Math.sin(o.ph * 3) : sx * 1.6 + 0.035 * Math.sin(time * 1.1 + o.ph), 3, w || 1); o.b = damp(o.b, dry ? 0.12 : sz * 1.6 + 0.035 * Math.cos(time * 0.9 + o.ph), 3, w || 1);
      if (o.n === 'buoy' && dry) { o.a = damp(o.a, 0.9, 1.5, w); }
      place_(o.m, V.set(o.x + o.dx, o.y, o.z + o.dz), Q.setFromEuler(EU.set(o.b, o.turn + 0.12 * Math.sin(time * 0.13 + o.ph), -o.a, 'YXZ')));
    }
    jets.step(w, time);
  }
  const built = {
    /** no lantern burns any more (c16 is lost) */
    lampsOut: false,
    /** everything stands as on the first day: sluices shut, gate up, weight and bell in their places, church upright, no crack, the tower on the town hall */
    whole() { built.lampsOut = false; for (const o of sluices) o.set(false, true); drum.goal = drum.open = 0; weight.fall = weight.v = 0; bell.userData.free = false; bell.userData.a = bell.userData.v = 0; tilt.v = 0; look.uCrack.value = 0; place_(parts.hat, new THREE.Vector3(...J.hat.slice(0, 3)), new THREE.Quaternion().setFromAxisAngle(YUP, J.hat[3] * Math.PI / 180)); step(0, 0); },
    /** golden bells: a place on the dam (degrees, metres towards the lake), and one on the ground */
    bellOn: (a, d = -4.3, up = 0) => on(a, K.top + 3.9 + up, d).toArray(), parts, list, tilt, uni: look, thing, move: place_, on, cranes, jets,
    /** what floats: hide it where its water is needed (trials) */
    swims, swim(yes) { for (const o of swims) o.m.userData.gone = !yes; }, sluices, drum, weight, bell, info: J, dam: K, damPack: dam, street, roofs: ROOFS,
    step,
    /** the bell in the church tower: k = how hard */
    ring(k = 1) { bell.userData.v = (bell.userData.v || 0) + 1.7 * k; },
    look(glass) {
      for (const p of pieces) { const u = p.userData, g = u.glow, i = p.piece; uAt.value[i].set(p.at.x, p.at.y, p.at.z, u.gone ? 0 : p.s); uTurn.value[i].copy(p.q); uGlowP.value[i].set(g.x * g.w, g.y * g.w, g.z * g.w, u.sign); }
      for (const m of list) { const u = m.userData; if (u.coarse) continue; m.visible = !u.gone && core.seen(V.copy(u.ball.center).applyMatrix4(m.matrixWorld), u.ball.radius, glass); }
      // only that part of a thing that lies in the directions one sees from the rifle
      const see = sector(glass); for (const m of sectors) { if (!m.visible) continue; if (!see || !m.geometry.userData.sector) m.geometry.setDrawRange(0, Infinity); else { const [a, n] = m.geometry.userData.sector(...see); if (n > 0) m.geometry.setDrawRange(a, n); else m.visible = false; } }
      { const far = !glass && damFar(); for (const m of midDam) m.visible &&= far; if (far) parts.dam0.visible = parts.dam1.visible = false; works.geometry = far ? pieceMid : pieceGeo; casters(); }
      { const mid = far_() && !glass; const low = lake.level < 397;      /* the lower hamlet lies close by: when it is dry, only the full houses are good enough */ for (const m of MID[0]) m.visible &&= mid; for (const m of MID[1]) m.visible &&= mid && !low && G.S.cam !== 'film'; if (mid) for (const n of FULL_) if (n !== 'front' || !low && G.S.cam !== 'film') parts[n].visible = false; }
      const L = G.fx.lamp;
      for (const o of sluices) { const g = o.lamp.userData.glow, k = 0.55 * g.w; L(V.copy(o.at).addScaledVector(S1.set(Math.sin(o.a * Math.PI / 180), 0, Math.cos(o.a * Math.PI / 180)), 3), 11, g.x * k, g.y * k, g.z * k, 8); }
      S1.set(1, 1, 1);
      const n = built.lampsOut ? 0 : look.uNight.value, time = U.uTime.value;
      // warning lamps on the crest: all together, slowly, like breathing
      const pulse = 0.12 + 1.15 * Math.max(0, Math.sin(time * 1.9)) ** 3; warn.userData.glow.w = pulse; if (pulse > 0.2) for (const [x, y, z] of K.warn) if (core.seen(V.set(x, y, z), 3, glass)) L(V, 7, 2.2 * pulse, 0.42 * pulse, 0.06 * pulse, 5);
      // the buoys blink one after the other, the lantern on the jetty burns
      for (const o of swims) if (o.n === 'buoy') { const k = o.m.userData.gone || built.lampsOut ? 0 : 0.10 + Math.max(0, Math.sin(time * 2.1 + o.i * 2.1)) ** 4; o.m.userData.glow.w = k; if (k > 0.14) { V.set(0, 4.9, 0).applyQuaternion(o.m.q).add(o.m.at); L(V, 3.4, 2.4 * k, 1.35 * k, 0.4 * k, 3); lake.lamp(V.x, V.y, V.z, 1.5 * k, 0.85 * k, 0.25 * k, 1.2); } }
      if (!built.lampsOut) { const [x, y, z] = J.jetty[1], k = 0.85 + 0.15 * Math.sin(time * 7) * Math.sin(time * 3.1); L(V.set(x, y, z), 3.0, 1.9 * k, 1.05 * k, 0.35 * k, 3); lake.lamp(x, y, z, 1.7 * k, 0.95 * k, 0.32 * k, 1.1); }
      for (const o of sluices) { const g = o.lamp.userData.glow, k = 0.34 * g.w; lake.lamp(o.at.x, o.at.y, o.at.z, g.x * k, g.y * k, g.z * k, 9); }
      if (n > 0.02) for (const [x, y, z] of J.lamps) if (y > lake.level && core.seen(V.set(x, y, z), 2, glass)) L(V, 1.8, 1.5 * n, 0.85 * n, 0.3 * n, 1);
      street.w = built.lampsOut ? 0 : 0.05 + n * 1.3; jets.look(glass);
    },
  };
  return built;
}

/** the drain pipes in the wall: thin jets that shoot out over the lake, more and stronger ones the longer the crack is. One mesh for all */
function createJets(own, K, uCrack, G, lake) {
  const n = K.pipes.length, g = own.keep(new THREE.InstancedBufferGeometry()), P = [], I = [], S = 16, A = new Float32Array(n * 4), B = new Float32Array(n * 4), at = new THREE.InstancedBufferAttribute(A, 4), to = new THREE.InstancedBufferAttribute(B, 4);
  for (let i = 0; i <= S; i++) for (const s of [-1, 1]) P.push(s, i / S, 0); for (let i = 0; i < S; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  // order: which one breaks when
  const ORDER = [3, 1, 6, 4, 8, 0, 5, 2, 7], from = K.pipes.map((_, i) => ORDER.indexOf(i)), k = new Float32Array(n), dir = K.pipes.map(([, , , a]) => new THREE.Vector3(Math.sin(a * Math.PI / 180), 0, Math.cos(a * Math.PI / 180)));
  K.pipes.forEach(([x, y, z], i) => { A.set([x, y, z, 0], i * 4); B.set([dir[i].x, dir[i].z, 0.31 * i + 0.1, 0], i * 4); }); to.setUsage(THREE.StaticDrawUsage); at.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.setAttribute('iA', at); g.setAttribute('iB', to); g.instanceCount = n;
  const m = own.add(new THREE.Mesh(g, own.shader({ ...PREMUL, side: THREE.DoubleSide, uniforms: {}, vertexShader: `
    in vec4 iA, iB; out vec3 vP; out vec4 vQ;
    void main() { float k = iA.w, v = 7. + 9. * k, T = sqrt(max(iA.y - uLake.x, .1) / 4.9) * 1.02, t = position.y * T; vec3 d = vec3(iB.x, 0., iB.y), c = iA.xyz + d * v * t - vec3(0., 4.9 * t * t, 0.), e = normalize(d * v - vec3(0., 9.8 * t, 0.)), s = normalize(cross(e, c - uCam)); float w = (.28 + .5 * k + 1.9 * position.y * position.y) * step(.01, k); w = max(w, length(c - uCam) * uPix * .8 * step(.01, k)); vP = c + s * position.x * w; vQ = vec4(position.x, position.y, iB.z, k); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`, fragmentShader: `
    in vec3 vP; in vec4 vQ;
    void main() { float a = texture(uNoise, vec2(vQ.x * .10 + vQ.z, vQ.y * 1.1 - uTime * 1.25)).r, b = texture(uNoise, vec2(vQ.x * .31 + vQ.z * 3., vQ.y * 2.9 - uTime * 2.3)).r, e = 1. - vQ.x * vQ.x, k = e * smoothstep(.30 + .16 * vQ.y, .52 + .10 * vQ.y, a * .55 + b * .45 + .10 * e) * (.92 - .45 * vQ.y) * min(1., vQ.w * 3.); if (k < .01) discard; vec3 c = vec3(.86, .92, .92) * (uAmbSky * 1.1 + uSunCol * .35 * cloudShade(vP)); o = vec4(haze(c, vP) * k, k); }` })), 9);
  m.frustumCulled = false; m.userData.mirror = true;
  return {
    k, mesh: m,
    step(w, time) {
      const c = uCrack.value; for (let i = 0; i < n; i++) { const o = from[i], want = Math.max(o < 2 ? 0.16 : 0, clamp((c - 0.06 - o * 0.085) * 4.5, 0, 1)) * (0.92 + 0.08 * Math.sin(time * 3 + i)); k[i] = damp(k[i], want, 1.6, w || 1); A[i * 4 + 3] = k[i];
        if (w > 0 && k[i] > 0.05 && G.fx.R() < w * 9 * (0.4 + k[i])) { const [x, y, z] = K.pipes[i], T = Math.sqrt(Math.max(y - lake.level, 0.1) / 4.9), v = 7 + 9 * k[i], R = G.fx.R; G.fx.blow(x + dir[i].x * v * T + (R() - 0.5) * 3, lake.level + 0.5, z + dir[i].z * v * T + (R() - 0.5) * 3, (R() - 0.5) * 2, 2 + 4 * k[i] * R(), 1 + R() * 2, 1.4 + 1.6 * k[i], 4 + 5 * k[i], 1.8, [0.56, 0.62, 0.63], { alpha: 0.34, fall: 2, drag: 0.8 }); } }
      at.needsUpdate = true;
    },
    look() { m.visible = k.some((v) => v > 0.01); },
  };
}
