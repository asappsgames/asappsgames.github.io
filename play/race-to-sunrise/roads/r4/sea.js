// r4, Storm coast: all water. The sea with real swell that breaks on the shore map (land.js) and turns into the mirror of the tidal flats,
// the great wave that closes over the causeway, the smaller waves that fall on the road, and the spray (all of it moved by the graphics card).
import * as THREE from 'three';
import { TAU, clamp, lerp, sstep, rng, glf } from '../../util.js';
import { AT } from './shape.js';
import { STORM } from './glsl.js';
import { BREAKERS, NOW, RISE, PERIOD, since } from './live.js';

export const JETS = 14;                                          // fountains of spray at the same time: the first ones belong to the BREAKERS
const f2 = (a) => `vec2(${glf(a[0])}, ${glf(a[1])})`;
const SWELL = [[[0.95, -0.31], 92, 2.1], [[0.80, 0.60], 58, 1.3], [[0.99, 0.12], 37, 0.8], [[0.62, -0.78], 23, 0.42]];

const SEA = /* glsl */`
uniform sampler2D uMap; uniform vec4 uMapAt, uFlat;              // uFlat: a point of the tidal road and its direction
float shoreAt(vec2 w) { vec2 u = (w - uMapAt.xy) * uMapAt.zw; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) return -300.; return textureLod(uMap, u, 0.).r; }
float flats(vec2 w) { if (uShow.z < .001) return 0.; vec2 d = w - uFlat.xy; float a = dot(d, uFlat.zw), b = abs(dot(d, vec2(-uFlat.w, uFlat.z))), n = texture(uNoise, w / 610.).r - .5; return smoothstep(460., 330., b + n * 170.) * smoothstep(-260., -90., a + n * 60.) * uShow.z; }
/** Height of the swell and its slope. A: how high it may be. */
vec3 swell(vec2 w, float A, float D) {
  vec3 s = vec3(0.); float t = uTime;
  ${SWELL.map(([d, l, a]) => { const k = TAU / l, c = Math.sqrt(9.81 / k); return `{ float p = dot(w, ${f2(d)}) * ${glf(k)} - t * ${glf(k * c)}, e = exp(sin(p) - 1.) * ${glf(a * 1.7)}; s += vec3(e - ${glf(a * 0.55)}, e * cos(p) * ${glf(k)} * ${f2(d)}) * smoothstep(${glf(l * 34)}, ${glf(l * 14)}, D); }`; }).join('\n  ')}
  return s * A;
}`;
const SEA_VS = STORM + SEA + /* glsl */`
uniform vec2 uLook; uniform vec4 uLip[${BREAKERS.length}], uLipD[${BREAKERS.length}]; out vec3 vP; out vec4 vS;
void main() {                                                    // a fan in front of the camera, finer when nearer
  vec2 p = vec2(position.x * uLook.x - position.z * uLook.y, position.x * uLook.y + position.z * uLook.x) + uCam.xz, w = p + uWrap.yz; float D = length(position.xz), off = -shoreAt(w), fl = flats(w), A = mix(.30, 1., uShow.y) * smoothstep(1., 70., off) * (1. - fl);
  vec3 s = swell(w, A, D); float n = texture(uNoise, w / 83.).r, ph = off * .135 + uTime * 1.15 + n * 5., br = pow(.5 + .5 * sin(ph), 7.) * smoothstep(120., 30., off) * smoothstep(-3., 6., off) * mix(.25, 3.1, uShow.y) * (1. - fl); 
  for (int i = 0; i < ${BREAKERS.length}; i++) { float t = uLip[i].w; if (t < -2.4 || t > .5) continue; vec2 d = p - uLip[i].xz, al = uLipD[i].xy; float a = dot(d, al) / uLipD[i].z, c = -dot(d, vec2(-al.y, al.x)), at = max(-t, 0.) * 15. + 2.; if (abs(a) > 1.5 || c < -3.) continue; float h = smoothstep(1.45, .6, abs(a)) * smoothstep(-2.4, -1.2, t) * smoothstep(.5, .1, t), q = (c - at) / (c > at ? 11. : 4.5); br += 3.6 * h * exp(-q * q); }      // the wave that is about to break
  vS = vec4(s.x, off, br, fl);
  vP = vec3(p.x, mix(s.x + br - .15 * (1. - fl), .52, fl) - D * D * 2.2e-7 * step(900., D), p.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); vH = 1.;
}`;
const SEA_FS = STORM + SEA + /* glsl */`
in vec3 vP; in vec4 vS; out vec4 o; uniform sampler2D uM0, uM1, uM2; uniform vec2 uScreen; uniform float uRoadMir;
void main() {
  vec3 V = uCam - vP; float D = length(V); V /= D; vec2 w = vP.xz + uWrap.yz; float off = vS.y, fl = vS.w, A = mix(.30, 1., uShow.y) * smoothstep(1., 70., off) * (1. - fl), k = exp(-D * .0022), k2 = exp(-D * .012); vec3 s = swell(w, A, D);
  vec4 n1 = texture(uNoise, w / 33. + uTime * vec2(-.022, .008)), n2 = texture(uNoise, w.yx / 12. + uTime * .035), n3 = texture(uNoise, w / 4.1 - uTime * vec2(.09, .02)), n4 = texture(uNoise, w / 131.);
  vec2 g = s.yz + ((n1.ba - .5) * .62 * mix(.45, 1., k) + (n2.ba - .5) * .55 * k + (n3.ba - .5) * .5 * k2) * mix(.35, 1., uShow.y) * (1. - fl); vec3 N = normalize(vec3(-g.x, 1., -g.y)), R = reflect(-V, N); R.y = abs(R.y) + .015; R = normalize(R); float nv = sat(dot(N, V)), F = .025 + .975 * pow(1. - nv, 5.); F = min(F, .72);
  vec3 sky = skyBase(R), sun = uSunCol * (pow(sat(dot(R, uSun)), 420.) * 5. + pow(sat(dot(R, uSun)), 40.) * .30 + pow(sat(dot(R, uSun)), 12.) * .05 * n3.r); vec4 cl = cloudAt(R); sky = mix(sky, uCloudLit * cl.r * cl.r * 1.6 + uCloudAmb * (.12 + cl.g) + sky * .1, cl.b * .8);
  // water: deep petrol, lighter where a crest is thin
  float crest = smoothstep(.5, 3.4, s.x + (n1.r - .5) * 1.1) * A; vec3 li = storm(vP, vec3(0., 1., 0.)), deep = mix(vec3(.0030, .0115, .0150), vec3(.010, .034, .040), n4.r) * (uAmb * 2.1 + li * .55 + uSunCol * .30), thin = vec3(.010, .085, .080) * (uAmb * 1.4 + li * .9 + uSunCol * .34 * (1. - .5 * sat(dot(V, uSun)))) * (crest * .9 + smoothstep(60., 8., off) * .5 + vS.z * .8);
  vec3 col = (deep + thin) * (1. - F) + (sky + vec3(.5, .62, 1.05) * uStrike.z * .5) * F + sun + vec3(1.3, 1.05, .66) * beamAt(vP) * (.10 + .85 * smoothstep(.60, .86, n3.r * .6 + n2.r * .4) * k2 + .10 * F);
  // foam: white horses, streaks along the wind, the wash at the shore
  float lace = smoothstep(.26, .62, (1. - n2.g) * .42 + n1.r * .40 + n3.r * .18), str = smoothstep(.60, .80, texture(uNoise, vec2(dot(w, vec2(-.31, -.95)) / 7., dot(w, vec2(.95, -.31)) / 61. - uTime * .02)).r), horse = smoothstep(.52, .84, crest * .95 + (n2.r - .5) * .9 + (n1.r - .5) * .7) * (.40 + .60 * lace), wash = smoothstep(17., 1., off + (n1.r - .5) * 14.) * smoothstep(.34, .64, (1. - n2.g) * .30 + n1.r * .45 + n3.r * .10 + .28 * vS.z) * (1. - fl), curl = smoothstep(.9, 2.2, vS.z + (n2.r - .5) * .9) * (.45 + .55 * lace);
  float foam = sat(max(max(horse, str * .20 * k * uShow.y) * mix(.12, 1., uShow.y), max(wash * mix(.55, .95, uShow.y), curl))) * (1. - fl); foam *= smoothstep(3200., 1200., D); vec3 fc = vec3(.60, .66, .66) * (pale() * 1.25 + li * .42 + uSunCol * .30) * (.42 + .62 * n3.r + .50 * n2.r) * (.80 + .45 * sat(N.x * .4 + N.y * .6 - .3)); col = mix(col, fc, foam);
  if (fl > .004) {                                               // the tide is out: sand with a skin of water, and the whole sky in it
    vec2 uv = gl_FragCoord.xy / uScreen; uv.y = 1. - uv.y; vec2 al = vec2(dot(w, uFlat.zw), dot(w, vec2(-uFlat.w, uFlat.z))); float hgt = texture(uNoise, vec2(al.x / 61., al.y / 260.)).r * .60 + texture(uNoise, vec2(al.x / 17., al.y / 74.) + .3).r * .30 + (n4.r - .5) * .30, water = smoothstep(.54, .43, hgt), rip = sin(dot(w, vec2(1.9, .55)) * 3.1 + 5. * texture(uNoise, w / 29.).r); vec2 rg = vec2(.96, .28) * rip * .085 * k2 * (1. - water) + (n2.ba - .5) * mix(.10, .035, water) * k + (n3.ba - .5) * .05 * k2;
    float fr = .05 + .95 * pow(1. - sat(V.y), 4.2), kk = 1. / (1. + D * .02); vec3 m0 = texture(uM0, uv + rg * .10 * kk).rgb, m1 = texture(uM1, uv + rg * .30 * kk + vec2(0., .004)).rgb, Rf = vec3(-V.x, V.y, -V.z) + vec3(rg.x, 0., rg.y); Rf.y = abs(Rf.y) + .01; vec3 far = skyBase(normalize(Rf)), mir = mix(far, mix(m1, m0, water * .85), uRoadMir);
    vec3 sand = mix(vec3(.115, .080, .056), vec3(.185, .135, .092), hgt) * (.80 + .25 * n3.r) * (uAmb * .75 + uSunCol * .30 * (.55 + .45 * rip * k2)); float bar = smoothstep(.55, .72, hgt); vec3 wet = sand * mix(1., .42, water) * (1. - .55 * fr * (1. - bar * .6)) + mir * mix(mix(.52, .20, bar), .96, water) * mix(fr, 1., .10); float edge = smoothstep(.10, .0, abs(water - .5) - .02) * .10; wet += edge * uSunCol * .10; col = mix(col, wet, smoothstep(.15, .75, fl + (n2.r - .5) * .35));
  }
  col = haze(col, vec3(0.), vP); o = vec4(sane(col), 1.);
}`;

// ------------------------------------------------------------------ the great wave: a sheet of water that curls from the ocean side over the road
const LEN = AT.waveEnd - AT.wave, IN = 0.60;                      // metres along the road; share of the sheet that is the inside
/** place across (right +) and height above the road of a point of the sheet. v: 0 foot, IN tip of the lip, 1 far down the back. x: metres along. */
const CURL = /* glsl */`
uniform vec4 uBig;                                               // metre of the car from the start of the wave, how far it has grown (0..1), how far it has closed (0..1), 1 on a wide screen: the whale keeps lower there
vec3 curlAt(float x, float v) {
  float u = x / ${glf(LEN)}, e = smoothstep(-.10, .20, u) * smoothstep(1.12, .80, u), wob = sin(x * .11 + uTime * 1.3) * .5 + sin(x * .047 - uTime * .9 + 1.) * .5, gone = smoothstep(12., 85., uBig.x - x), size = mix(.16, 1., uBig.y) * mix(.34, 1., e) * (1. + .035 * wob) * (1. - .60 * gone), shift = (1. - uBig.y) * 34. + (1. - e) * 15. - gone * 5.;
  float curl = mix(mix(.85, 1.9, uBig.y), 3.78, uBig.z) + .07 * wob; curl = mix(1.15, curl, smoothstep(.30, .92, e)); vec2 c = vec2(shift + .9, 5.8 * size), r = vec2(12.9, 9.8) * size;
  if (v < ${glf(IN)}) { float a = mix(-1.25, curl, pow(v / ${glf(IN)}, .92)); return vec3(c.x + cos(a) * r.x, c.y + sin(a) * r.y, a); }
  float t = (v - ${glf(IN)}) / ${glf(1 - IN)}, q = smoothstep(0., .62, t), a = mix(curl, .95, q), th = mix(.12, 3.4 * size, q * q); vec2 p = c + vec2(cos(a), sin(a)) * (r + th); float b = smoothstep(.55, 1., t); b *= b; return vec3(mix(p, vec2(shift + 96., -4.2), b), a);
}`;
const BIG_VS = CURL + /* glsl */`
uniform vec4 uAxis; uniform vec2 uAxisY; out vec3 vP, vN; out vec4 vW;                                         // uAxis: start of the wave x, z, direction of the road; uAxisY: height of the road
vec3 world(float x, vec3 c) { return vec3(uAxis.x + uAxis.z * x - uAxis.w * c.x, uAxisY.x + c.y, uAxis.y + uAxis.w * x + uAxis.z * c.x) - vec3(uWrap.y, 0., uWrap.z); }
void main() { float x = position.x * ${glf(LEN * 1.12)} - ${glf(LEN * 0.06)}, v = position.y; vec3 c = curlAt(x, v), p = world(x, c), a = world(x + 1.5, curlAt(x + 1.5, v)), b = world(x, curlAt(x, v < .99 ? v + .01 : v - .01)); vN = cross(a - p, b - p) * (v < .99 ? 1. : -1.); vP = p; vW = vec4(x, v, c.z, c.x); gl_Position = lay(p, uAxisY.x); }`;
const BIG_FS = CURL + STORM + /* glsl */`
in vec3 vP, vN; in vec4 vW; ${'in float vH; out vec4 o;'} uniform vec3 uTail;
float cap(vec2 p, vec2 a, vec2 b, float r, float r2) { vec2 d = p - a, e = b - a; float h = clamp(dot(d, e) / dot(e, e), 0., 1.); return length(d - e * h) - mix(r, r2, h); }
/** A whale swims inside the wall of water: its outline, metres. */
float whale(vec2 p) {
  float t = uTime * 1.7, bend = sin(t - p.x * .13) * .55 * smoothstep(4., -11., p.x); p.y -= bend + .35 * sin(p.x * .16); float body = max(abs(p.y + .25 * smoothstep(3., 9., p.x)) - 2.35 * sqrt(max(1. - pow(max(p.x, 0.) / 9.4, 2.6), 0.)) * step(-0.01, p.x) - step(p.x, 0.) * mix(2.35, .34, smoothstep(0., -11.5, p.x)), abs(p.x) - 11.8 + 2.4 * step(0., p.x));
  float fin = cap(p, vec2(3.6, -1.4), vec2(-1.6 + sin(t) * .8, -6.4 - cos(t) * .7), .95, .22), tail = min(cap(p, vec2(-11.2, 0.), vec2(-14.6, 2.6), .55, .12), cap(p, vec2(-11.2, 0.), vec2(-14.8, -2.3), .55, .12)), dorsal = cap(p, vec2(-3.2, 1.9), vec2(-4.8, 3.0), .5, .1); float d = min(min(body, fin), min(tail, dorsal)); return d;
}
void main() {
  if (uMir > .5 && vH < 0.) discard; float x = vW.x, v = vW.y, a = vW.z; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN + 1e-5); bool inside = v < ${glf(IN)}; if (dot(N, V) < 0.) N = -N; float y = inside ? a * 11. : a * 11. + 40.;
  float up = uTime * (inside ? 7.5 : 3.), k = exp(-D * .010); float q = x + y * .34 + 5.5 * (texture(uNoise, vec2(x / 71., (y - up) / 67.)).r - .5); vec4 n1 = texture(uNoise, vec2(q / 11., (y - up) / 53.)), n2 = texture(uNoise, vec2(q / 3.7, (y - up * 1.15) / 17.) + .3), n3 = texture(uNoise, vec2(x / 37. + .02 * uTime, (y - up * .6) / 31.)); vec3 T = normalize(cross(N, vec3(uAxis_.x, 0., uAxis_.y)) + 1e-5);
  N = normalize(N + (n1.b - .5) * .95 * vec3(uAxis_.x, 0., uAxis_.y) + (n2.b - .5) * .55 * k * vec3(uAxis_.x, 0., uAxis_.y) + (n3.a - .5) * .5 * T); vec3 R = reflect(-V, N); float F = .03 + .75 * pow(1. - sat(dot(N, V)), 4.);
  // light that comes through: thin at the lip and in the roof, thick at the foot; the storm behind it is the lamp
  float thick = inside ? mix(.35, 5.2, smoothstep(2.9, -.5, a)) + 1.6 * (n3.r - .5) : 1.6 + 2. * smoothstep(.7, .95, v), gone = smoothstep(12., 85., uBig.x - x); thick = max(thick + (n1.r - .5) * 1.5, .15);
  vec3 lampL = normalize(vec3(uHouse.x - vP.x - uWrap.y, 40., uHouse.y - vP.z - uWrap.z)); float ahead = pow(sat(dot(-V, lampL) * .5 + .5), 6.); vec3 back = uAmb * 1.5 + vec3(.80, .95, 1.10) * uStrike.z * 1.35 + vec3(1.0, .86, .55) * uHouse.w * (.02 + .20 * ahead + .30 * beamAt(vP)), X = exp(-thick * vec3(1.30, .46, .50)); vec3 col = back * X * vec3(.30, .76, .74) * (.42 + 1.05 * n3.r);
  if (inside && uMir < .5) { float go = sat(uBig.x / 215.), sw = uBig.x + mix(mix(74., 60., uBig.w), mix(6., 16., uBig.w), go), aw = mix(mix(.62, 1.72, go * go * (3. - 2. * go)), mix(.34, 1.25, go * go), uBig.w); vec2 p = vec2(x - sw, (a - aw) * 11.); { float c = .95, s = -.30; p = mat2(c, s, -s, c) * p; } float d = whale(p * mix(.92, .70, uBig.w)); float in_ = smoothstep(.9, -.9, d) * smoothstep(-20., 20., uBig.x) * smoothstep(${glf(LEN + 30)}, ${glf(LEN - 40)}, sw + 10.); col += back * vec3(.010, .042, .044) * smoothstep(22., 0., max(d, 0.)) * 1.6 * smoothstep(-20., 20., uBig.x); col *= 1. - in_ * .93; col += back * vec3(.02, .10, .10) * smoothstep(1.2, .1, abs(d)) * smoothstep(-20., 20., uBig.x) * .5 * step(sw, ${glf(LEN)}); }
  col += vec3(.0025, .012, .015) * (uAmb * 3. + uStrike.z); col += (skyBase(vec3(R.x, abs(R.y), R.z)) * .7 + vec3(.55, .66, 1.05) * uStrike.z * .8) * F * (inside ? .55 : 1.);
  { float f = dot(vP - uTail, vec3(uAxis_.x, 0., uAxis_.y)), r = length(vP - uTail - f * vec3(uAxis_.x, 0., uAxis_.y)); col += vec3(1., .10, .05) * .16 * exp(-(f + 2.) * (f + 2.) * .012) * exp(-r * .06) * (.4 + n1.r) + vec3(.85, .95, 1.1) * smoothstep(4., 26., f) * exp(-f * .018) * .085 * (.25 + 1.5 * n2.r) * smoothstep(2.4, -.4, a); }                       // the car's own lamps on the water
  float lace = smoothstep(.46, .78, n1.g * .5 + n2.g * .5), lines = smoothstep(.56, .80, n1.r * .65 + n2.r * .35), foam = inside ? lines * .30 * smoothstep(-1.2, .6, a) * (.4 + n3.r) + smoothstep(${glf(IN - 0.085)}, ${glf(IN)}, v + (n2.r - .5) * .06) * .95 + smoothstep(-.35, -.95, a + (n2.r - .5) * .7) * .8 : smoothstep(${glf(IN + 0.16)}, ${glf(IN)}, v + (n2.r - .5) * .10) + lace * .30 + smoothstep(.80, 1., v) * .25; foam = sat(max(foam, gone * (.45 + .6 * lace)));
  vec3 fc = vec3(.52, .60, .62) * (pale() * .8 + back * .20 + storm(vP, N) * .30); col = mix(col, fc, foam); float al = 1.; col = haze(col, vec3(0.), vP); o = vec4(sane(col), uMir > .5 ? vH : al);
}`;

// ------------------------------------------------------------------ a wave that falls on the road: the same curl, small and quick
const LIP_VS = STORM + /* glsl */`
uniform vec4 uLip[${BREAKERS.length}], uLipD[${BREAKERS.length}]; in vec2 aI; out vec3 vP, vN, vG; out vec4 vW;       // uLip: foot of the wall x, y, z and seconds since the strike; uLipD: along x, z, half length, how far it reaches
vec3 at(vec4 L, vec4 E, float x, float v) {                       // first a wall of water shoots up, then its head leans over the road and falls
  float t = L.w, e = smoothstep(1., .52, abs(x)), up = smoothstep(-.32, .22, t), lean = smoothstep(.0, .95, t), down = smoothstep(.42, 1.12, t), n = texture(uNoise, vec2(x * .23 + aI.y, .37)).r, n2 = texture(uNoise, vec2(x * .9 + aI.y * 3., .71)).r;
  float H = 7.2 * e * (.55 + .75 * n + .25 * n2), a = v * mix(.25, 2.5, lean), R = H / max(mix(1., .72, lean), .1), across = -1.2 + (1. - cos(a)) * R * .62 + E.w * .52 * v * v * lean, h = (sin(a) / max(sin(min(mix(.25, 2.5, lean), 1.571)), .24)) * H * up * (1. - down * mix(.75, 1.0, v)) - (1. - up) * 1.4;
  vec2 al = E.xy, ac = vec2(-al.y, al.x); return L.xyz + vec3(al.x * x * E.z + ac.x * across, max(h, -1.4), al.y * x * E.z + ac.y * across);
}
void main() { int i = int(aI.x + .5); vec4 L = uLip[i], E = uLipD[i]; float x = position.x, v = position.y; if (L.w < -.5 || L.w > 1.4) { gl_Position = vec4(2., 2., 2., 1.); return; } vec3 p = at(L, E, x, v), a = at(L, E, x + .02, v), b = at(L, E, x, v + .02); vN = cross(a - p, b - p); vP = p; vW = vec4(x * E.z, v, L.w, aI.y); vG = groundAt(uBreak[i].x + x * E.z, -5. + v * 5.); gl_Position = lay(p, L.y); }`;
const LIP_FS = STORM + /* glsl */`
in vec3 vP, vN, vG; in vec4 vW; in float vH; out vec4 o;
void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN + 1e-5); if (dot(N, V) < 0.) N = -N; float t = vW.z, x = vW.x, v = vW.y, y = v * 5.5 - t * 3.4; vec4 n1 = texture(uNoise, vec2(x / 17. + vW.w, y / 21.)), n2 = texture(uNoise, vec2(x / 5.3 + vW.w * 3., y / 9.)), n3 = texture(uNoise, vec2(x / 4.1, y / 5.6) + .4); N = normalize(N + vec3(n1.b - .5, n3.a - .5, n2.b - .5) * 1.2);
  float torn = n1.r * .45 + n2.r * .35 + n3.r * .20, al = smoothstep(.0, .30, torn + .50 - .95 * smoothstep(.45, 1., v) - .95 * smoothstep(.45, 1.25, t) - .6 * smoothstep(.55, 1., abs(x) / 18.)) * .94; if (al < .02) discard;
  float F = pow(1. - sat(dot(N, V)), 3.), foam = sat(smoothstep(.36, .72, n2.r * .5 + n3.r * .3 + .42 * v) + .5 * smoothstep(.1, .8, t)); vec3 li = storm(vP, N), am = pale() * 1.75 + vG * .42;
  vec3 col = mix(vec3(.010, .042, .050), vec3(.030, .115, .120), v * .8 + n1.r * .3) * (am * 1.6 + li * .6) + (skyBase(vec3(N.x, abs(N.y), N.z)) + vec3(.4, .5, .85) * uStrike.z) * F * .3; col = mix(col, vec3(.55, .64, .68) * (am + li * .42) * (.45 + .9 * n3.r), foam * .9); col = haze(col, vec3(0.), vP); o = vec4(sane(col) * al, al);
}`;

// ------------------------------------------------------------------ spray
const JET_VS = STORM + /* glsl */`
uniform vec4 uJet[${JETS}], uJetD[${JETS}]; in vec4 iR, iQ; out vec2 vQ, vS; out vec4 vC; out float vY;           // uJet: place and age, uJetD: along x, z, half length, strength. iR: slot and three random numbers, iQ: four more
void main() {
  int i = int(iR.x + .5); vec4 J = uJet[i], E = uJetD[i]; float t = J.w - iR.y * .38, life = mix(.9, 2.3, iQ.x) * (.7 + .3 * E.w); if (J.w < 0. || t < 0. || t > life || E.w < .01) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 al = E.xy, ac = vec2(-al.y, al.x); float x = iR.z * 2. - 1., e = 1. - .65 * x * x, vy = mix(5., 17., iR.w * iR.w * .6 + iQ.y * .4) * E.w * e, va = mix(-.5, 6.5, iQ.z) * E.w, dr = 1.1; float q = (1. - exp(-dr * t)) / dr; vec3 p = J.xyz + vec3(al.x, 0., al.y) * x * E.z + vec3(ac.x, 0., ac.y) * (va * q * 2.0 + 1.6 * t) + vec3(0., vy * q * 1.35 - 4.4 * t * t, 0.);
  float k = t / life, r = mix(.7, 3.4, sqrt(k)) * mix(.6, 1.35, iQ.w) * (.55 + .45 * E.w); vec4 v = viewMatrix * vec4(p, 1.); float D = -v.z, c = cos(iQ.x * 6.3 + t * .7), s = sin(iQ.x * 6.3 + t * .7); vec2 d = mat2(c, s, -s, c) * position.xy * r; v.xy += d; vec3 wp = p + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * d.y;
  vY = (wp.y - J.y + 1.6) / max(r * .5, .2); vQ = position.xy; vS = iQ.zy * 3.; vec3 li = storm(p, vec3(0., .7, 0.)); vC = vec4(vec3(.56, .62, .65) * (pale() * 1.75 + (i < ${BREAKERS.length} ? groundAt(uBreak[i].x + x * E.z, -5.) * .5 : vec3(0.)) + li * .8 + uSunCol * .30), smoothstep(0., .10, k) * (1. - k) * (1. - k) * .95 * smoothstep(1.5, 7., D)); vec4 hz = vec4(p, 1.); vC.rgb = haze(vC.rgb, vec3(0.), p); gl_Position = projectionMatrix * v; vH = 1.;
}`;
const JET_FS = 'in vec2 vQ, vS; in vec4 vC; in float vY; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; vec4 n = texture(uNoise, vQ * .17 + vS), m = texture(uNoise, vQ * .55 + vS.yx); float a = (1. - r * r) * smoothstep(.40, .82, n.r * .55 + m.r * .45 + (1. - r) * .30) * vC.a * smoothstep(0., 1., vY); o = vec4(vC.rgb * (.45 + .95 * m.r) * a, a); }';

/** place, tools: see more() in place.js. Returns what storm.js moves. breakers: the waves that fall on the road. wave: with the great wave. edit(name, code): the last word on a shader. back: the car drives towards smaller metres (r4b). */
export function buildSea(place, { put, keep, material, uniforms, ADD, OVER }, { breakers = BREAKERS, wave = true, edit = (_, code) => code, back = false } = {}) {
  const { course } = place, a = course.row(AT.turnEnd + 60, {}), W = uniforms; W.uFlat.value.set(a.x, a.z, Math.sin(a.th), -Math.cos(a.th)); const quad = keep(new THREE.PlaneGeometry(2, 2)), v4 = (n) => ({ value: Array.from({ length: n }, () => new THREE.Vector4(0, -99, 0, -9)) }), r = rng(41), own = { uLook: { value: new THREE.Vector2(1, 0) }, uLip: v4(breakers.length), uLipD: v4(breakers.length) };
  { // the fan: 136 degrees wide, rings that grow; it turns with the camera
    const na = 84, nr = 82, P = new Float32Array((na + 1) * (nr + 1) * 3), I = []; for (let j = 0; j <= nr; j++) { const u = j / nr, r = j === 0 ? 0.01 : 2.5 * j + 7600 * u ** 5.2; for (let i = 0; i <= na; i++) { const t = (i / na - 0.5) * 2.38, k = (j * (na + 1) + i) * 3; P[k] = Math.cos(t) * r; P[k + 2] = Math.sin(t) * r; } } for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const q = j * (na + 1) + i; I.push(q, q + na + 1, q + 1, q + 1, q + na + 1, q + na + 2); }
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setIndex(I); own.sea = put(g, material(edit('sea', SEA_VS), edit('water', SEA_FS), { ...W, uLook: own.uLook, uLip: own.uLip, uLipD: own.uLipD }, { side: THREE.DoubleSide }), 6, false);
    own.sea.onBeforeRender = (_, __, cam) => { const e = cam.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; own.uLook.value.set(-e[8] / l, -e[10] / l); };
  }
  if (wave) { // the great wave
    const r = course.row(AT.wave, {}), n = 96, m = 44, P = [], I = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) P.push(i / n, j / m, 0); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = i * (m + 1) + j; I.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2); } const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    own.uBig = { value: new THREE.Vector4(-1e3, 0, 0, 0) }; own.uTail = { value: new THREE.Vector3() }; const ax = { uAxis: { value: new THREE.Vector4(r.x, r.z, Math.sin(r.th), -Math.cos(r.th)) }, uAxisY: { value: new THREE.Vector2(r.y, 0) }, uAxis_: { value: new THREE.Vector2(Math.sin(r.th), -Math.cos(r.th)) } };
    own.big = put(g, material(BIG_VS, 'uniform vec2 uAxis_;\n' + BIG_FS, { ...W, ...ax, uBig: own.uBig, uTail: own.uTail }, { side: THREE.DoubleSide }), 5, true); own.big.visible = false;
  }
  { // the waves that fall on the road
    const n = 28, m = 14, P = [], I = [], g = keep(new THREE.InstancedBufferGeometry()), id = new Float32Array(breakers.length * 2); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) P.push(i / n * 2 - 1, j / m, 0); for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const q = i * (m + 1) + j; I.push(q, q + m + 1, q + 1, q + 1, q + m + 1, q + m + 2); } breakers.forEach((_, i) => { id[i * 2] = i; id[i * 2 + 1] = r(); });
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aI', new THREE.InstancedBufferAttribute(id, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(I); g.instanceCount = 0; const seeds = id.filter((_, i) => i % 2); /** Only the waves near metre s are drawn. */ own.near = (s) => { let n = 0; breakers.forEach((b, i) => { const d = back ? s - b.s : b.s - s; if (d > -60 && d < 420) { id[n * 2] = i; id[n * 2 + 1] = seeds[i]; n++; } }); if (n && id[0] !== own.first) { own.first = id[0]; g.attributes.aI.needsUpdate = true; } if (n !== g.instanceCount) { g.instanceCount = n; g.attributes.aI.needsUpdate = true; } own.lips.visible = n > 0; }; own.lips = put(g, material(edit('lip', LIP_VS), edit('lip water', LIP_FS), { ...W, uLip: own.uLip, uLipD: own.uLipD }, { ...OVER, side: THREE.DoubleSide }), 13, true);
    breakers.forEach((b, i) => { const q = course.row(b.s, {}), lat = -(course.edge(b.s, -1) + 0.7), p = new THREE.Vector3(); course.place(b.s, lat, 0, p); own.uLip.value[i].set(p.x, q.y, p.z, -9); own.uLipD.value[i].set(Math.sin(q.th), -Math.cos(q.th), b.half, b.lat + b.wide / 2 - lat); });
  }
  { // spray
    const big = 112, small = 46, n = BREAKERS.length * big + (JETS - BREAKERS.length) * small, slot = (i) => (i < BREAKERS.length * big ? Math.floor(i / big) : BREAKERS.length + Math.floor((i - BREAKERS.length * big) / small)), g = keep(new THREE.InstancedBufferGeometry()), R = new Float32Array(n * 4), Q = new Float32Array(n * 4); for (let i = 0; i < n; i++) { R.set([slot(i), r(), r(), r()], i * 4); Q.set([r(), r(), r(), r()], i * 4); } g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('iR', new THREE.InstancedBufferAttribute(R, 4)); g.setAttribute('iQ', new THREE.InstancedBufferAttribute(Q, 4)); g.instanceCount = n;
    own.uJet = v4(JETS); own.uJetD = v4(JETS); own.jets = put(g, material(edit('jet', JET_VS), JET_FS, { ...W, uJet: own.uJet, uJetD: own.uJetD }, OVER), 14, false);
  }
  return own;
}
export { clamp, lerp, sstep, NOW, RISE, PERIOD, since };
