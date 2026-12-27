// The end of a cup: three round stages on the last stretch of the road, in the sunrise. The three best cars stand on them, the trophy turns over the winner, confetti falls.
// If the player is not among the three, his own car stands beside them on the road. Built when it is needed (about 9,000 triangles, 5 drawings), gone when one leaves.
// The camera first visits the third, then the second, then the winner, and goes back until all are seen; with fewer movements it stands there at once.
import * as THREE from 'three';
import { material, ADD, OVER } from './place.js';
import { V3, clamp, lerp, sstep } from './util.js';

// where the three stand (the first one first): metres to the right, metres behind the front, size and height of the stage, how far the car is turned
const SPOTS = [{ x: 0, z: 0, r: 2.72, h: 1.16, turn: 0.50 }, { x: -3.35, z: 2.95, r: 2.55, h: 0.78, turn: 0.42 }, { x: 3.35, z: 3.1, r: 2.55, h: 0.50, turn: -0.46 }], BESIDE = { x: 5.15, z: -1.9, turn: -0.70 }, VISIT = 1.35, OUT = 1.9;
const MEDAL = [new V3(1.0, 0.60, 0.13), new V3(0.72, 0.84, 1.0), new V3(1.0, 0.40, 0.15)];

const VS = /* glsl */`in float aWho; out vec3 vP, vN, vL; flat out int vI; uniform vec3 uO, uRt, uFd; void main() { vec3 p = position; vL = p; vI = int(aWho + .5); vP = uO + uRt * p.x + vec3(0., p.y, 0.) + uFd * p.z; vN = uRt * normal.x + vec3(0., normal.y, 0.) + uFd * normal.z; gl_Position = lay(vP, uO.y); }`;
const CUT = 'in float vH; out vec4 o;\n#define CUT if (uMir > .5 && vH < 0.) discard;\n#define OUT(c) o = vec4(sane(c), uMir > .5 ? vH : 1.);\n';
// stage: stone with a satin top, a ring of light in the colour of the medal, the number on its front; and the shadow of the car that stands on it
const STAGE_FS = /* glsl */`in vec3 vP, vN, vL; flat in int vI; uniform vec4 uSpot[3], uCarOn[3]; uniform vec3 uMedal[3], uFd, uRt; uniform float uLit[3]; ${CUT}
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * sat(dot(q, d) / dot(d, d))); }
float digit(int n, vec2 p) { p.x -= (p.y - .5) * .20; float d; const float w = .27; vec2 A = vec2(-w, 1.), B = vec2(w, 1.), C = vec2(-w, .5), E = vec2(w, .5), F = vec2(-w, 0.), G = vec2(w, 0.);
  if (n == 0) d = min(seg(p, vec2(.06, 1.), vec2(.06, 0.)), seg(p, vec2(.06, 1.), vec2(-.18, .80))); else if (n == 1) d = min(min(min(seg(p, A, B), seg(p, B, E)), min(seg(p, C, E), seg(p, C, F))), seg(p, F, G)); else d = min(min(min(seg(p, A, B), seg(p, B, E)), min(seg(p, C, E), seg(p, E, G))), seg(p, F, G)); return d - .085; }
void main() {
  CUT vec4 S = uSpot[vI]; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN + 1e-5), M = uMedal[vI], g = vec3(0.), R = reflect(-V, N); vec2 q = vL.xz - S.xy; float r = length(q), up = N.y * .5 + .5, px = D * .0011, lit = uLit[vI], ao = 1.;
  vec3 alb = vec3(.052, .056, .072); float gloss = .5, n = texture(uNoise, vP.xz * .31).r, n2 = texture(uNoise, vec2(atan(q.y, q.x) * 1.9, vL.y * .9)).g;
  if (N.y > .8) { // the top
    alb *= .82 + .36 * smoothstep(.2, .8, texture(uNoise, vec2(r * 2.6, .37)).r) + .14 * n; vec4 C = uCarOn[vI]; vec2 k = vec2(C.x * q.x + C.y * q.y, C.x * q.y - C.y * q.x); vec2 e = max(abs(k) - vec2(.62, 1.85), 0.); float sh = smoothstep(.95, .0, length(e)) * C.z; ao = 1. - .86 * sh * sh; gloss = 1.1 * ao;
    float line = smoothstep(px, -px, abs(r - (S.z - .17)) - .022); g += M * line * 5.0 * lit; g += M * exp(-abs(r - (S.z - .17)) * 7.) * .22 * lit; alb *= 1. - line;
  } else {
    alb *= .7 + .5 * n2; float y = vL.y, band = smoothstep(px, -px, abs(y - (S.w - .115)) - .030); g += M * band * 6.0 * lit + M * exp(-abs(y - (S.w - .115)) * 9.) * .20 * lit * step(y, S.w);
    float a = (atan(q.x, -q.y) - (vI == 0 ? 0. : vI == 1 ? -.44 : .44)) * S.z, hh = S.w * .50; vec2 p = vec2(a, y - S.w * .19) / hh; if (abs(p.x) < 1.) { float d = digit(vI, p), w = px / hh * 1.2; g += M * (smoothstep(w, -w, d) * 3.6 + .30 * exp(-max(d, 0.) * 9.)) * lit; }
    ao = smoothstep(-.05, .5, y) * .6 + .4; gloss = .7;
  }
  vec3 L = uAmb * (.40 + .75 * up) * ao + uSunCol * sat(dot(N, uSun)) * .6 * ao + vec3(.30, .28, .27) * sat(dot(N, normalize(-uFd + vec3(0., .9, 0.) + uRt * .5))) * ao; float F = .04 + .55 * pow(1. - sat(dot(N, V)), 5.); g += skyBase(vec3(R.x, abs(R.y), R.z)) * F * gloss * ao;
  vec3 c = haze(alb * L * 1.5, g, vP); OUT(c)
}`;
const CUP_VS = /* glsl */`uniform vec4 uCup; uniform float uBig; out vec3 vP, vN; out vec2 vL; uniform vec3 uO; void main() { float c = cos(uCup.w), s = sin(uCup.w); vec3 p = position * uBig, n = normal; vL = vec2(length(position.xz), position.y); vP = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + uCup.xyz; vN = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z); gl_Position = lay(vP, uO.y); }`;
const CUP_FS = /* glsl */`in vec3 vP, vN; in vec2 vL; uniform vec3 uFd, uRt; uniform float uShow; ${CUT}
void main() {
  CUT vec3 V = normalize(uCam - vP), N = normalize(vN + 1e-5); if (dot(N, V) < 0.) N = -N; vec3 R = reflect(-V, N); float nv = sat(dot(N, V)), foot = step(vL.y, .17), side = dot(R, uRt), front = -dot(R, uFd);
  // polished metal lives from what it mirrors: a dark studio with tall soft lamps, and a little of the real sky
  vec3 gold = mix(vec3(1., .56, .12), vec3(1., .86, .55), pow(1. - nv, 3.)), env = skyBase(vec3(R.x, abs(R.y), R.z)) * mix(.10, .42, smoothstep(-.4, .7, R.y)) + vec3(.10, .075, .07) * (1. + R.y);
  env += vec3(1.25, 1.18, 1.08) * 3.6 * smoothstep(.17, .09, abs(side - .52)) * smoothstep(-.55, -.2, R.y) * smoothstep(.95, .75, R.y) * step(0., front) + vec3(1.15, .80, .70) * 1.7 * smoothstep(.30, .16, abs(side + .66)) * smoothstep(-.6, -.2, R.y) + vec3(1.1, 1.05, 1.) * 2.4 * smoothstep(.80, .93, R.y) + uSunCol * .55 * pow(sat(dot(R, uSun)), 24.);
  float line = smoothstep(.02, .0, abs(vL.y - 1.02)) + smoothstep(.02, .0, abs(vL.y - .90)); gold *= 1. - .35 * line;
  vec3 c = gold * (env * 1.05 + uAmb * .16); c = mix(c, vec3(.03, .032, .04) * (uAmb * 2. + 1.) + env * (.05 + .4 * pow(1. - nv, 5.)), foot); c = haze(c * uShow, vec3(0.), vP); OUT(c)
}`;
const GLOW_VS = 'uniform vec4 uCup; out vec2 vQ; void main() { vQ = position.xy; vec4 v = viewMatrix * vec4(uCup.xyz + vec3(0., .72, 0.), 1.); v.xy += position.xy * 2.5; v.z -= .8; gl_Position = projectionMatrix * v; }';
const GLOW_FS = 'in vec2 vQ; uniform float uShow; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; float a = atan(vQ.y, vQ.x), k = 1. - r, ray = pow(.5 + .5 * cos(a * 9. + uTime * .35), 3.) * .6 + pow(.5 + .5 * cos(a * 14. - uTime * .22 + 1.), 4.) * .4; o = vec4(vec3(1., .66, .26) * (k * k * k * .55 + ray * k * k * smoothstep(.12, .4, r) * .34) * uShow, 0.); }';
const SHADE_FS = 'in vec3 vP, vN, vL; flat in int vI; uniform vec4 uSpot[3]; in float vH; out vec4 o; void main() { float r = length(vL.xz - uSpot[vI].xy) - uSpot[vI].z; float a = exp(-max(r, 0.) * 2.4) * smoothstep(1.5, 1.0, r) * .62; o = vec4(vec3(0.), a); }';
const DARK_FS = `in vec3 vP, vN, vL; flat in int vI; ${CUT}void main() { CUT OUT(haze(vec3(.012, .012, .016) * (uAmb + .3), vec3(0.), vP)) }`;
// confetti: nearly half of it flies out of two cannons beside the stage, the rest keeps falling from above. Everything is worked out from its number and the time
const PAPER_VS = /* glsl */`uniform vec3 uO, uRt, uFd; uniform vec4 uGo; out vec3 vC; out float vF; void main() {
  float i = float(gl_InstanceID), a = h11(i * 1.71 + .3), b = h11(i * 2.33 + 9.1), c = h11(i * 3.17 + 4.7), d = h11(i * 5.39 + 2.2), t, on = 1.; vec3 p;
  if (i < uGo.y * .45) { t = uGo.x - a * .28; float sd = b < .5 ? -1. : 1., k = 1.7, e = (1. - exp(-k * max(t, 0.))) / k; vec3 v = vec3(-sd * (2. + 6.5 * d), 11. + 7. * c, (h11(i * 7.7) - .35) * 5.); p = vec3(sd * uGo.z, .5, -1.6) + v * e; p.y -= 2.9 / k * (max(t, 0.) - e); on = step(0., t); }
  else { float T = 6.5 + 3.5 * a; t = uGo.x - .9 - T * b * .8; on = step(0., t); t = mod(max(t, 0.), T); p = vec3((c * 2. - 1.) * uGo.z * 1.35, 9.4 - 1.45 * t, d * 9. - 3.6); }
  p.x += sin(t * 2.1 + a * 6.28) * .34; p.z += cos(t * 1.7 + b * 6.28) * .28; on *= smoothstep(.0, .25, p.y); float w = t * (3.2 + 5. * c) + a * 6.28, y = t * (1.2 + 2. * d) + b * 6.28; vec3 A = vec3(cos(y), 0., sin(y)), B = vec3(-sin(y) * sin(w), cos(w), cos(y) * sin(w)); vec2 q = position.xy * vec2(.070, .046) * (1. + .8 * d) * on;
  vec3 l = p + A * q.x + B * q.y, n = cross(A, B); vec3 P = uO + uRt * l.x + vec3(0., l.y, 0.) + uFd * l.z; vF = .30 + .70 * abs(dot(normalize(uRt * n.x + vec3(0., n.y, 0.) + uFd * n.z), normalize(uCam - P)));
  int k6 = int(h11(i * 9.13 + 1.) * 6.); vC = k6 == 0 ? vec3(1., .26, .08) : k6 == 1 ? vec3(1., .62, .10) : k6 == 2 ? vec3(.95, .12, .40) : k6 == 3 ? vec3(.10, .68, .62) : k6 == 4 ? vec3(.42, .22, .95) : vec3(.95, .92, .85); vH = 1.; gl_Position = projectionMatrix * viewMatrix * vec4(P, 1.); }`;
export const PAPER_FS = 'in vec3 vC; in float vF, vH; out vec4 o; void main() { o = vec4(sane(vC * vF * (uAmb * 1.5 + uSunCol * .32 + .34)), 1.); }';

/** Turned bodies in one: list of [profile [[r, y], ...], who, x, z]. */
function turned(list, around = 72) {
  const P = [], N = [], W = [], I = []; for (const [prof, who, cx, cz] of list) for (let k = 0; k + 1 < prof.length; k++) {
    const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1, at = P.length / 3; for (let i = 0; i <= around; i++) { const a = i / around * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); for (const [r, y] of [[r0, y0], [r1, y1]]) { P.push(cx + c * r, y, cz + s * r); N.push(c * dy / l, -dr / l, s * dy / l); W.push(who); } }
    for (let i = 0; i < around; i++) { const o = at + i * 2; I.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  }
  return { P, N, W, I };
}
const body = ({ P, N, W, I }) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); if (W) g.setAttribute('aWho', new THREE.Float32BufferAttribute(W, 1)); g.setIndex(I); return g; };
/** The cup: a smooth turned body with two handles, 1.32 m high. */
function cup() {
  const raw = [[0, 0], [0.34, 0], [0.34, 0.05], [0.30, 0.07], [0.30, 0.15], [0.26, 0.17], [0.15, 0.20], [0.075, 0.27], [0.055, 0.36], [0.085, 0.42], [0.055, 0.48], [0.10, 0.56], [0.25, 0.66], [0.36, 0.80], [0.425, 0.98], [0.45, 1.16], [0.462, 1.29], [0.485, 1.32], [0.455, 1.315], [0.43, 1.16], [0.36, 0.90], [0.20, 0.72], [0, 0.68]], g = new THREE.LatheGeometry(raw.map(([r, y]) => new THREE.Vector2(r, y)), 56), P = [...g.attributes.position.array], N = [...g.attributes.normal.array], I = [...g.index.array]; g.dispose();
  for (const sd of [1, -1]) { const c = new THREE.CatmullRomCurve3([[0.40, 1.16], [0.58, 1.22], [0.70, 1.10], [0.66, 0.92], [0.50, 0.80], [0.33, 0.77]].map(([x, y]) => new V3(x * sd, y, 0))), t = new THREE.TubeGeometry(c, 26, 0.032, 9, false), at = P.length / 3; P.push(...t.attributes.position.array); N.push(...t.attributes.normal.array); for (const i of t.index.array) I.push(at + i); t.dispose(); }
  return body({ P, N, I });
}

export class Podium {
  constructor(world, light, calm) { this.world = world; this.light = light; this.calm = calm; this.on = false; this.shot = { eye: new V3(), aim: new V3(), fov: 40, k: 1 }; this.meshes = []; this.own = []; this.cars = []; this.t = 0; this.s = 0; this.mine = null; this.O = new V3(); this.R = new V3(); this.U = new V3(); this.F = new V3(); }
  /** list: up to three of { rival: number } or anything else for the player's own car, the winner first. rivals: of race.js. top: height of the player's car, the cup floats above it. Everything is made here but not shown yet: show(). */
  open(list, place, rivals, rig, top = 1.2) {
    this.close(); const { world, light, O, R, F, U } = this, v = (value) => ({ value }), c = place.course, s = this.s = place.road.loop.at + 30, own = this.own, put = (g, m, ...a) => { own.push(g, m); const o = world.put(g, m, ...a); o.visible = false; this.meshes.push(o); return o; }; this.rig = rig; this.place = place; this.t = 0; this.top = top; c.place(s, 0, 0, O, R, U, F); O.y += 0.005; this.turnedTo = c.th(s);
    this.cars = []; this.mine = null; list.slice(0, 3).forEach((e, i) => { const q = SPOTS[i], n = this.#row(q.x, q.z, q.turn, q.h); if (e && e.rival !== undefined && e.rival !== null && rivals[e.rival]) this.cars.push({ i: e.rival, who: rivals[e.rival].who, now: n, land: 0, brake: 0.55, burn: 0, s: n.s, lat: n.lat, v: 0, seat: i }); else if (!this.mine) this.mine = { ...n, seat: i }; }); if (!this.mine) this.mine = { ...this.#row(BESIDE.x, BESIDE.z, BESIDE.turn, 0), seat: 3 };
    const on = [0, 0, 0].map(() => new THREE.Vector4(1, 0, 0, 0)); for (const q of [...this.cars, this.mine]) if (q.seat < 3) { const a = SPOTS[q.seat].turn; on[q.seat].set(Math.cos(a), Math.sin(a), 1, 0); }
    const u = this.u = { uO: v(O), uRt: v(R), uFd: v(F), uSpot: v(SPOTS.map((q) => new THREE.Vector4(q.x, q.z, q.r, q.h))), uCarOn: v(on), uMedal: v(MEDAL), uLit: v([0, 0, 0]), uCup: v(new THREE.Vector4()), uShow: v(0), uBig: v(1.22), uGo: v(new THREE.Vector4(-9, 440, 7.4, 0)) };
    put(body(turned(SPOTS.map(({ x, z, r, h }, i) => [[[r + 0.16, 0], [r + 0.14, 0.05], [r + 0.03, 0.09], [r, 0.14], [r, h - 0.05], [r - 0.015, h - 0.02], [r - 0.05, h], [0, h]], i, x, z]))), material(light, VS, STAGE_FS, u), 1); put(cup(), material(light, CUP_VS, CUP_FS, u), 1); put(body(turned(SPOTS.map(({ x, z, r }, i) => [[[r + 1.5, 0.012], [r, 0.012]], i, x, z]), 48)), material(light, VS, SHADE_FS, u, { ...OVER, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 5, false);
    // the rivals are made to be seen from outside and at speed: their wheel arches are open to the other side. Here somebody looks closely, so a dark box fills them
    if (this.cars.length) { const P = [], N = [], W = [], I = []; for (const q of this.cars) { const a = SPOTS[q.seat], b = new THREE.BoxGeometry(1.26, 0.44, 3.7), C = Math.cos(a.turn), S = Math.sin(a.turn), p = b.attributes.position.array, n = b.attributes.normal.array, at = P.length / 3; for (let i = 0; i < p.length; i += 3) { P.push(a.x + C * p[i] - S * p[i + 2], a.h + 0.42 + p[i + 1], a.z + S * p[i] + C * p[i + 2]); N.push(C * n[i] - S * n[i + 2], n[i + 1], S * n[i] + C * n[i + 2]); W.push(q.seat); } for (const i of b.index.array) I.push(at + i); b.dispose(); } put(body({ P, N, W, I }), material(light, VS, DARK_FS, u, { side: THREE.DoubleSide }), 1, false); }
    put(new THREE.PlaneGeometry(2, 2), material(light, GLOW_VS, GLOW_FS, u, ADD), 13, false); if (!this.calm) { const q = new THREE.PlaneGeometry(2, 2), g = new THREE.InstancedBufferGeometry(); g.index = q.index; for (const k in q.attributes) g.setAttribute(k, q.attributes[k]); g.instanceCount = u.uGo.value.y; put(g, material(light, PAPER_VS, PAPER_FS, u, { side: THREE.DoubleSide }), 3, false); }
    return this;
  }
  /** One of the race's rows of numbers for a car that stands x metres to the right and z behind the front, turned to the camera. */
  #row(x, z, turn, lift) { return { s: this.s + z, lat: x, v: 0, latV: 0, psi: Math.PI - turn, pitch: 0, roll: 0, hv: 0, spin: 1.1, wheel: turn > 0 ? -0.34 : 0.34, wing: 0.7, tilt: 0.02, lift }; }
  show() { this.on = true; this.t = 0; for (const o of this.meshes) o.visible = true; this.update(0); }
  close() { this.on = false; for (const o of this.meshes) this.world.take(o); for (const x of this.own) x.dispose(); this.meshes = []; this.own = []; this.cars = []; }
  /** From the stage's own metres (right, up, behind the front) into the world. */
  #at(x, y, z, out) { return out.copy(this.O).addScaledVector(this.R, x).addScaledVector(this.F, z).setY(this.O.y + y); }
  /** Is this point of the world inside one of the stages? */
  inside(p) { const x = p.x - this.O.x, z = p.z - this.O.z, a = x * this.R.x + z * this.R.z, b = x * this.F.x + z * this.F.z, y = p.y - this.O.y; return SPOTS.some((q) => y < q.h + 0.14 && Math.hypot(a - q.x, b - q.z) < q.r + 0.25); }
  /** Does the player's car stand in the picture? Beside the stages it only comes when the camera has seen the others. */
  get seen() { return this.mine.seat < 3 || this.t >= this.late; }
  /** Seconds after which the winner is shown. */
  get late() { return this.calm ? 0 : VISIT * 2; }
  update(dt) {
    this.t += dt; const { t, u, shot, late } = this, win = t - late, high = SPOTS[0].h + Math.max(1.92, this.mine.seat === 0 ? this.top + 0.55 : 0), down = this.calm ? 0 : 3.2 * Math.pow(1 - sstep(0.15, 1.35, win), 2), lit = u.uLit.value; lit[2] = this.calm ? 1 : sstep(0.05, 0.5, t); lit[1] = this.calm ? 1 : sstep(VISIT + 0.05, VISIT + 0.5, t); lit[0] = this.calm ? 1 : sstep(0.05, 0.6, win);
    this.#at(0, high + down + 0.05 * Math.sin(t * 1.3), 0.15, E); u.uCup.value.set(E.x, E.y, E.z, t * 0.85); u.uShow.value = this.calm ? 1 : sstep(0.1, 0.7, win); u.uGo.value.x = win - 0.35;
    // --- the camera
    if (!this.calm && t < VISIT * 2) { const i = t < VISIT ? 2 : 1, q = SPOTS[i], k = (t % VISIT) / VISIT, sd = Math.sign(q.x); this.#at(q.x + sd * lerp(2.1, 0.7, k), q.h + lerp(0.62, 0.86, k), q.z - lerp(5.0, 5.6, k), shot.eye); this.#at(q.x, q.h + 0.56, q.z - 0.1, shot.aim); shot.fov = clamp(this.rig.fit(26, shot.eye.distanceTo(shot.aim), 4.6, 2.1), 26, 72); return; }
    const k = this.calm ? 1 : sstep(0.55, 0.55 + OUT, win), a = this.calm ? 0.10 : 0.20 * Math.sin((t - late) * 0.13 + 0.5), D = lerp(6.6, 13.5, k), far = this.mine.seat === 3, wide = lerp(4.6, far ? 12.6 : 10.5, k), whole = high * 1.084 + 2.1, tall = lerp(3.2, whole, k); /* whole: from the number on the winner's stage to a hand above the cup, which stands a little nearer than the middle of the picture */ const off = far ? 0.85 * k : 0; this.#at(off + Math.sin(a) * D + lerp(1.4, 0, k) * (1 - k), lerp(0.75, 2.05 + 0.25 * Math.sin(t * 0.11), k), lerp(0, 1.2, k) - Math.cos(a) * D, shot.eye); this.#at(off, lerp(SPOTS[0].h + 0.75, whole / 2 - 0.1, k), lerp(0, 1.2, k), shot.aim); shot.fov = clamp(this.rig.fit(20, D, wide, tall), 20, 78);
  }
}
const E = new V3();
