// Every shader of Northern lake. They stand on the chunks AIR and LAY of shaders.js.
//   NORTH   what makes this place: the northern lights as light on snow and ice (northAt), and the head lamps of the cars (heads)
//   ICE     black lake ice one can look into: cracks at its skin, veils of cracks and bubbles below it (assets/r5/ice.webp), all shifted by how the look bends in ice
//   ROAD, LAKE   the same ice with and without a road on it      LONG   banks of snow, walls of ice, the cave      PROP   things      SKY, CURTAIN   night, curtains of light, the morning with its ring round the sun
// Whole blocks stand on one line: comments inside only as /* */.
import { CARS, MIRROR_UV } from '../../shaders.js';
import { glf } from '../../util.js';
import { AT, ICE as FLAGS, POOLS } from './shape.js';

export const LAMPS = 3;
const OUT = 'out vec4 o;\n';

export const NORTH = /* glsl */`
uniform float uNorth, uDance, uRace, uTip, uUp; uniform vec3 uAurA, uAurB, uAurC; uniform vec4 uHeadP[${LAMPS}], uHeadD[${LAMPS}];
/* slow fields of green and violet that wander over the snow */
vec3 northAt(vec2 p) {
  float a = texture(uNoise, p * .0009 + vec2(uDance * .0040, uDance * .0016)).r, b = texture(uNoise, p * vec2(.0019, .0009) - vec2(uDance * .0060, .13)).r, r = pow(.5 + .5 * sin(dot(p, vec2(.021, .013)) - uDance * .9), 6.) * uRace;
  return mix(uAurA * .9, uAurB * .62 + uAurA * .10, smoothstep(.42, .70, a)) * (.16 + .62 * smoothstep(.34, .76, b) + .55 * r) * uNorth * 1.3 / (1. + .42 * uNorth);
}
/* head lamps: a hard core and a wide soft skirt */
vec3 heads(vec3 P, vec3 N) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < ${LAMPS}; i++) {
    vec4 A = uHeadP[i]; if (A.w < .01) continue; vec3 r = P - A.xyz; float f = dot(r, uHeadD[i].xyz); if (f < .3 || f > 210.) continue; float d2 = dot(r, r), side = (d2 - f * f) / (f * f + 1.);
    sum += vec3(1.05, 1.06, 1.12) * A.w * (.80 * exp(-side * 24.) + .26 * exp(-side * 3.4)) / (1. + d2 * .0011) * exp(-f * .008) * smoothstep(.3, 4., f) * (.30 + .70 * sat(-dot(N, r) / sqrt(d2) * 1.3));
  }
  return sum;
}
vec3 snowCol(float n) { return mix(vec3(.50, .60, .76), vec3(.76, .82, .92), n); }
/* light that lies in snow and ice: the night above, the northern lights, lamps */
vec3 nightOn(vec3 P, vec3 N, vec3 north) { float up = N.y * .5 + .5; return uAmb * (.32 + .68 * up) + north * (.20 + .80 * up * up) * .55 + heads(P, N) + uSunCol * sat(dot(N, uSun) * .85 + .15) * .30; }
/* crystals that flash when the eye moves */
float glint(vec3 P, vec3 V, float D) { vec3 q = P * 15., c = floor(q), f = fract(q) - .5; float h = h31(c), t = sin(h * 612. + dot(V, vec3(31., 23., 37.)) * 1.7); return step(.965, h) * smoothstep(.42, .05, length(f)) * pow(max(t, 0.), 12.) * smoothstep(34., 9., D); }
`;

/* How far one sees sideways per metre of depth when the look bends in ice */
const ICE = /* glsl */`
uniform sampler2D uIce;
vec2 bent(vec3 V) { float h = length(V.xz), s = h / 1.31; return -V.xz / max(h, 1e-3) * s / sqrt(1. - s * s); }
/* what stands in the ice: x cracks at the skin, y veils and deep cracks, z bubbles. w: metres in the world */
vec3 inIce(vec2 w, vec2 b, float D) {
  vec2 p = w / 28., q = mat2(.78, .63, -.63, .78) * w; float near = smoothstep(46., 18., D); vec3 a = texture(uIce, p).rgb; float veil = texture(uIce, (w + b * .20) / 28.).g, deep = texture(uIce, (q + mat2(.78, .63, -.63, .78) * b * 1.3) / 71. + .3).g, big = texture(uIce, q / 71. + .3).r;
  float bub = 0.; if (near > .01) { bub = texture(uIce, (w + b * .30) / 28. + .43).b; if (uFine > .5) bub = max(bub, max(texture(uIce, (w + b * .62) / 28. + .43).b * .72, texture(uIce, (w + b * 1.0) / 28. + .43).b * .5)); bub *= near; }
  return vec3(a.r + big * 1.1, veil + deep * .55, bub);
}
`;

const CARS_ON = /* glsl */`
  for (int i = 0; i < uNear; i++) {
    vec4 c = uCars[i], k = uCarK[i]; vec2 r = vP.xz - c.xy, far_ = r - vec2(c.z, -c.w) * 9.; float rest = 1. - dot(far_, far_) / 400.; if (rest < 0.) continue; rest = min(1., rest * 3.); vec2 p = vec2(dot(r, vec2(c.w, c.z)), dot(r, vec2(c.z, -c.w)));
    vec2 b2 = abs(p) - vec2(.86, 2.05); float d = length(max(b2, 0.)) + min(max(b2.x, b2.y), 0.), f = 1. - k.x; shade *= 1. - f * .90 * smoothstep(.62, -.35, d); dark *= 1. - f * .50 * smoothstep(.25, -.35, d);
    if (uDawn > .02) { float al = -dot(r, uSunXZ), ac = dot(r, vec2(uSunXZ.y, -uSunXZ.x)); shade *= 1. - f * .55 * uDawn * smoothstep(1.5 + al * .05, .5, abs(ac)) * smoothstep(-.5, 1.2, al) * exp(-max(al, 0.) * .13); }
    if (i == 0) add += uUnder * f * (.10 + .90 * smoothstep(-.5, .1, d)) * exp(-max(d, 0.) * 1.5) * 3.4;
    float back = -p.y - 2.1; red += vec3(1., .035, .02) * k.y * rest * smoothstep(-.2, .9, back) / (1. + back * back * .22 + p.x * p.x * .7) * step(0., back + .2);
    float fr = p.y - 2.1; add += vec3(.8, .92, 1.1) * k.z * rest * smoothstep(.2, 4., fr) * exp(-fr * .055) / (1. + pow(abs(p.x) / (1.2 + fr * .24), 4.)) * 1.5;
    vec2 j = r + vec2(c.z, -c.w) * 3.2; add += vec3(.65, .60, .95) * k.w * exp(-dot(j, j) * .28) * 1.1;
  }
  add += uGlow * exp(-dot(vP - uGlowAt.xyz, vP - uGlowAt.xyz) * uGlowAt.w);`;

/* ------------------------------------------------------------------ the road over the lake */
export const ROAD_VS = NORTH + /* glsl */`in vec2 aR; in float aW; out vec3 vP, vN, vR; void main() { vec3 p = position; vN = normal; if (aR.x > ${glf(AT.slab - 14)} && aR.x < ${glf(AT.lip + 8)}) { p.y *= uUp; vN = normalize(mix(vec3(0., 1., 0.), vN, uUp)); } vP = p; vR = vec3(aR, aW); vH = 1.; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
export const roadFS = ({ start, finish }) => NORTH + ICE + OUT + /* glsl */`
in vec3 vP, vN, vR; uniform sampler2D uM0, uM1, uM2, uDeep; uniform vec2 uScreen; uniform float uWet, uRoadMir; uniform vec4 uCars[${CARS}], uCarK[${CARS}], uGlowAt, uDisc, uTower; uniform vec3 uGlow, uUnder; uniform int uNear;
${MIRROR_UV}
/* the great crack: where it lies, how wide it stands open */
float crackAt(float s) { return 4.6 * sin((s - 2960.) * .0118 + .5) + 1.9 * sin((s - 2960.) * .0305 + 1.1); }
float gape(float s) { float w = 0.; ${POOLS.slice(FLAGS).map(([s, , len, w]) => `w = max(w, ${glf(w / 2)} * sqrt(max(0., 1. - pow((s - ${glf(s)}) / ${glf(len / 2)}, 2.))));`).join(' ')} return w; }
void main() {
  float s = vR.x, l = vR.y, hw = vR.z; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN + 1e-5); float nv = max(dot(N, V), 0.); vec2 w = vP.xz + uWrap.yz, q = vec2(l, s + uWrap.x), b = bent(V);
  vec4 n0 = texture(uNoise, w * .37), n1 = texture(uNoise, w / 9.7 + .21), n2 = texture(uNoise, w / vec2(31., 43.) + .37), wind = texture(uNoise, vec2(dot(w, vec2(.62, .78)) / 9., dot(w, vec2(-.78, .62)) / 74.)); float px = fwidth(l), land = 1. - smoothstep(${glf(AT.shore - 4)}, ${glf(AT.shore + 34)}, s + (n1.r - .5) * 26.);
  /* where snow lies: at the edges, in long streaks the wind has laid across, none where the wind has swept or on the bare ice under the flags */
  float cave = step(${glf(AT.cave)}, s) * step(s, ${glf(AT.out)}), drift = smoothstep(.56, .88, wind.r * .52 + n2.r * .30 + n1.r * .16 + smoothstep(hw - 3.4, hw - .2, abs(l)) * .26 - .10 * smoothstep(5., 1., abs(l))), sn = max(drift * (.35 + .9 * n1.r) * (1. - .85 * cave), land * (.80 + .3 * n1.r)); float bare = 0.;
  ${POOLS.slice(0, FLAGS).map(([ps, pl, len, wd]) => `{ vec2 e = vec2((s - ${glf(ps)}) / ${glf(len / 2)}, (l - ${glf(pl)}) / ${glf(wd / 2)}); bare = max(bare, smoothstep(1.15, .85, length(e) + (n2.r - .5) * .5)); }`).join('\n  ')} sn *= (1. - bare * .96) * mix(1., .55, smoothstep(4000., 4400., s)) * mix(1., .55, smoothstep(4950., 5300., s));
  /* snow that creeps over the ice in the wind */
  float creep = smoothstep(.60, .84, texture(uNoise, vec2(dot(w, vec2(.62, .78)) / 5. , dot(w, vec2(-.78, .62)) / 38. + uTime * .16)).r * .7 + texture(uNoise, w / 13. + uTime * vec2(-.10, .12)).r * .3) * (1. - cave) * .22; sn = max(sn, creep * smoothstep(120., 20., D) + creep * .4);
  vec3 I = inIce(w, b, D); float white = I.x * 1.05 + I.y * .30 + I.z * .62;
  /* wheels have polished two lines in every lane; studs have scratched them */
  float lane = hw / 3., u = l / lane, rut = exp(-pow((abs(fract(u) - .5) - .26) * 7., 2.)) * (1. - bare), scr = texture(uNoise, vec2(l * 1.9, (s + uWrap.x) * .011)).r * texture(uNoise, vec2(l * 4.7, (s + uWrap.x) * .023) + .4).r; float skid = smoothstep(.22, .50, scr) * (.25 + .75 * rut) * smoothstep(60., 8., D) * (1. - sn) * (1. - bare); sn *= 1. - .45 * rut;
  /* what is drawn on it with frost: start, grid, finish; and a thin seam at both edges */
  float mk = 0., st = s - ${glf(start + 50)}; if (abs(st) < .35 && abs(l) < hw) mk = 1.; float gs = fract((s - ${glf(start)}) / 8.); if (s > ${glf(start - 4)} && s < ${glf(start + 48)}) { float g = abs(abs(l) - 3.2); mk = max(mk, step(g, 1.35) * step(abs(gs - .72), .012) + step(abs(g - 1.35), .06) * step(.60, gs) * step(gs, .73)); }
  float fin = s - ${glf(finish)}, ck = 0.; if (fin > 0. && fin < 5.4) { ck = 1.; mk = step(.5, fract((floor(l / .9) + floor(fin / .9)) * .5)); sn *= .15; } mk *= .75 + .4 * n0.r; float edge = smoothstep(.10 + px, .10 - px * .5, abs(abs(l) - (hw - .75))) * step(fract((s + uWrap.x) / 6.), .62) * (1. - land); mk = max(mk, edge * .55 * (.5 + n0.r));
  /* the crack */
  float open_ = 0., lip = 0., cg = 0., dcg = 0., wide = 0.; if (s > ${glf(AT.crack)} && s < uTip) {
    float cl = crackAt(s) + (n0.r - .5) * .9 + (n1.r - .5) * 1.6, fresh = exp(-(uTip - s) * .010), gp = gape(s); wide = .16 + .34 * n2.r + gp; float dc = abs(l - cl); dcg = dc; open_ = smoothstep(wide + .06 + px, wide - .04, dc); lip = smoothstep(wide + .75, wide + .05, dc) * (1. - open_);
    float br = abs(fract((s + (l - cl) * (sin(floor(s / 7.) * 2.4) * .8) + (n1.r - .5) * 2.6) / 7.) - .5) * 7., reach = 2.2 + 6.5 * fract(sin(floor(s / 7. + .5) * 12.98) * 437.); float side = smoothstep(.07 + px * .7, .02, br) * smoothstep(reach, reach * .3, dc) * step(wide, dc); lip = max(lip, side * .8); cg = (exp(-max(dc - wide, 0.) * 1.15) * .75 + side * 1.1) * (.40 + 1.5 * fresh); sn *= 1. - open_; }
  sn = sat(sn + mk * .9); vec3 G = groundAt(s, l), north = northAt(w) * (1. - cave), add = vec3(0.), red = vec3(0.); float shade = 1., dark = 1.;${CARS_ON}
  vec3 L = G * .80 + uAmb * .70 + north * .42 + uSunCol * sat(dot(N, uSun)) * .9, body = vec3(.0014, .0062, .0092) * (uAmb * 6. + north * 1.6 + .10) + (vec3(.0, .012, .013) * north + uSunCol * vec3(.004, .010, .014)) * (.5 + n2.r);
  vec3 lit = L * shade + (add * 1.5 + red * 2.4), ice = body + lit * (vec3(.46, .66, .74) * white * .50 + vec3(.006, .022, .027)) + lit * vec3(.36, .44, .50) * skid * .16;
  ${'' /* the drowned village: lamps that still burn, seven metres down */}
  { vec2 t = (w + b * 6.2 - uTower.xy); t = vec2(dot(t, uTower.zw), dot(t, vec2(-uTower.w, uTower.z))) / 96. + .5; if (t.x > 0. && t.x < 1. && t.y > 0. && t.y < 1.) { vec3 dv = texture(uDeep, t).rgb; ice += (vec3(1.55, .72, .22) * dv.r * (.86 + .14 * sin(uTime * 1.3 + w.x * .3)) * 1.5 + vec3(.55, .30, .11) * dv.b * .30 + vec3(.030, .085, .095) * dv.g * (.8 + north)) * (1. - white * .45) * (1. - .55 * uDawn); } }
  vec3 glowC = mix(uAurC, vec3(1.3, .34, .62), .5) * (.7 + .5 * uNorth); ice = mix(ice, vec3(.001, .005, .009) + glowC * .10 * exp(-(wide - dcg) * 1.6), open_); ice += glowC * cg * .62 * (1. - open_) * (.7 + .3 * sin(uTime * 7. + s * .4));
  /* the mirror: sharp on bare ice, soft where frost lies */
  vec2 g = (n0.ba - .5) * .16 * exp(-D * .05) + (n1.ba - .5) * .20 * exp(-D * .03) + (I.xy - .3) * .10 * exp(-D * .06); g *= mix(1., .25, bare); if (open_ > .01) g += open_ * (texture(uNoise, w / 3. + uTime * .05).ba - .5) * .8;
  vec2 uv = gl_FragCoord.xy / uScreen; uv.y = 1. - uv.y; uv.x = clamp(uv.x, .002, .998); vec2 off = g * vec2(.030, .075) / (1. + D * .035); vec3 m0 = texture(uM0, mirrorBack(vP, uv) + off * .8).rgb, m1 = texture(uM1, uv + off * 1.6).rgb, m2 = texture(uM2, uv + off * 1.6 + vec2(0., .012)).rgb;
  float Fr = .055 + .945 * pow(1. - nv, 3.4), rough = sat(.22 + .5 * I.x + .35 * skid + .55 * wind.r * (1. - bare) - .25 * bare - open_); vec3 refl = mix(m0 * 1.02, mix(m1, m2, .5), rough) * Fr * uRoadMir * uWet;
  vec3 snow = snowCol(n0.r * .5 + n1.r * .5) * (L * shade * 1.0 + (add + red) * 1.1) * .92 * (.86 + .28 * n0.r); if (sn > .05 && uFine > .5) snow += glint(vP, V, D) * (north * .5 + add * 2. + uSunCol * .25 + .02) * 2.2 * sn;
  vec3 col = mix(ice + refl * dark * (1. - ck * mk * .6), snow + refl * .06, sn * (1. - open_)); col = mix(col, snowCol(.9) * (L + add) * .9 + glowC * .35, lip * .85);
  float ce = smoothstep(.10, .05, abs(abs(l) - (hw - .24))) * step(fract((s + uWrap.x) / 7.), .040 + D * .0007) * (1. - land); col += mix(vec3(1.5, .62, .12), vec3(1.3, .9, .5), uDawn) * ce * (2.6 + dot(add, vec3(1.5))) * (1. - .7 * uDawn);
  if (uDisc.w > .001) { vec2 r = vP.xz - uDisc.xy; float d = length(r), a = atan(r.y, r.x) + uDisc.z, wd = max(fwidth(d), .012), rim = smoothstep(wd * 1.5 + .022, wd * .5, abs(d - 3.45)), tick = smoothstep(.10 + wd, .10 - wd, abs(d - 3.72)) * step(.62, fract(a * 72. / 6.2831853)) * step(fract(a * 6. / 6.2831853), .82); vec3 lamp = vec3(1.0, .50, .20); col = mix(col, col * (.55 + .45 * smoothstep(3.3, 3.6, d)), uDisc.w); col += (lamp * rim * 7. + vec3(.75, .85, 1.) * tick * .8 + lamp * exp(-abs(d - 3.45) * 3.2) * .16) * uDisc.w; }
  col = haze(col, vec3(0.), vP); o = vec4(sane(col), 1.);
}`;

/* ------------------------------------------------------------------ the lake beside it, one big disc round the camera. Where the ice has torn: black water */
export const LAKE_VS = 'out vec3 vP; void main() { vP = position + vec3(uCam.x, -.03, uCam.z); vH = 1.; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }';
/** gap: axes of the lip (Course.axes): x, z, sin, cos. */
export const lakeFS = (gap) => NORTH + ICE + OUT + /* glsl */`
in vec3 vP; uniform sampler2D uM0, uM1, uM2, uDeep; uniform vec2 uScreen; uniform float uWet, uSeaMir; uniform vec4 uTower;
${MIRROR_UV}
void main() {
  vec3 V = uCam - vP; float D = length(V); V /= D; vec2 w = vP.xz + uWrap.yz, b = bent(V), e = w - vec2(${glf(gap.x)}, ${glf(gap.z)}); float nv = max(V.y, 0.), fa = dot(e, vec2(${glf(gap.sin)}, ${glf(-gap.cos)})), fb = dot(e, vec2(${glf(gap.cos)}, ${glf(gap.sin)}));
  vec4 n1 = texture(uNoise, w / 9.7 + .21), n2 = texture(uNoise, w / vec2(31., 43.) + .37), n3 = texture(uNoise, w / 157.), wind = texture(uNoise, vec2(dot(w, vec2(.62, .78)) / 9., dot(w, vec2(-.78, .62)) / 74.)); vec3 north = northAt(w);
  float d0 = fa + fb * .22 + (n3.r - .5) * 60. + (n2.r - .5) * 14. + (n1.r - .5) * 3.2, lead = min(d0 - 3., 262. - (fa + fb * .10 + (n3.r - .5) * 70. + (n2.r - .5) * 12. + (n1.r - .5) * 3.)); if (fa < 60. && abs(fb) < 24.) lead = min(lead, fa - 2.); if (fa > 200. && abs(fb) < 30.) lead = min(lead, 270. - fa);
  vec2 uv = gl_FragCoord.xy / uScreen; uv.y = 1. - uv.y; vec2 u0 = mirrorBack(vP, uv); vec3 col;
  if (lead > 0.) {                                                /* open water: ink that holds the whole sky; thin new ice where it is quiet */
    vec4 a = texture(uNoise, w / 23. + uTime * .010), c = texture(uNoise, w.yx / 7.1 - uTime * .021); vec2 g = (a.ba - .5) * .5 + (c.ba - .5) * .35 * exp(-D * .01); float F = .03 + .97 * pow(1. - nv, 4.2), young = smoothstep(.54, .66, n2.b * .6 + n1.b * .4) * smoothstep(.0, 9., lead) * .5; vec2 sh = g * vec2(.05, .13) / (1. + D * .006);
    vec3 mir = mix(texture(uM0, u0 + sh).rgb, texture(uM1, uv + sh * 1.8).rgb, .30); col = mir * mix(F, 1., .16) + vec3(.0006, .0040, .0070) + north * vec3(.004, .010, .010); col = mix(col, vec3(.03, .055, .07) * (uAmb * 2. + north * .7 + uSunCol * .1) + mir * F * .6, young);
    col += (vec3(.10, .55, .62) * .5 + uAurA * .5) * uNorth * exp(-lead * .55) * .10 + snowCol(.6) * (uAmb + north * .4) * smoothstep(.55, .0, lead) * .5;
  } else {
    float snow = smoothstep(.36, .60, wind.r * .42 + n3.r * .46 + n2.r * .20 + .05), rim = smoothstep(-2.4, -.2, lead); snow = max(snow, rim * .8 * n1.r); vec3 I = inIce(w, b, D); float white = I.x * 1.05 + I.y * .30 + I.z * .62, far = smoothstep(260., 900., D); snow = mix(snow, .52, far);
    vec3 L = uAmb * .75 + north * .46 + heads(vP, vec3(0., 1., 0.)) * 1.2 + uSunCol * sat(uSun.y) * .9, ice = vec3(.0014, .0062, .0092) * (uAmb * 6. + north * 1.6 + .10) + uSunCol * vec3(.004, .010, .014) * (.5 + n2.r) + L * (vec3(.46, .66, .74) * white * .55 + vec3(.010, .034, .040));
    { vec2 t = (w + b * 6.2 - uTower.xy); t = vec2(dot(t, uTower.zw), dot(t, vec2(-uTower.w, uTower.z))) / 96. + .5; if (t.x > 0. && t.x < 1. && t.y > 0. && t.y < 1.) { vec3 dv = texture(uDeep, t).rgb; ice += (vec3(1.55, .72, .22) * dv.r * 1.5 + vec3(.55, .30, .11) * dv.b * .30 + vec3(.030, .085, .095) * dv.g * (.8 + north)) * (1. - white * .45) * (1. - .55 * uDawn); snow *= .55; } }
    vec2 g = (n1.ba - .5) * .22 * exp(-D * .03) + (I.xy - .3) * .10 * exp(-D * .06), sh = g * vec2(.030, .075) / (1. + D * .035); vec3 mir = mix(texture(uM0, u0 + sh).rgb, texture(uM1, uv + sh * 2.).rgb, .45); float F = .055 + .945 * pow(1. - nv, 3.4);
    vec3 sc = snowCol(n1.r) * L * .92 * (.82 + .36 * n2.r) + uSunCol * vec3(.05, .035, .03) * smoothstep(.35, .75, n1.r) * uDawn; if (D < 40. && uFine > .5) sc += glint(vP, V, D) * (north * .5 + uSunCol * .25 + .02) * 2.; col = mix(ice + mir * F * uWet * (1. - .55 * far), sc + mir * F * .05, snow);
  }
  col = haze(col, vec3(0.), vP); o = vec4(sane(col), 1.);
}`;

/* ------------------------------------------------------------------ banks, walls and cave: aM 0 snow, 1 ice, 2 the cave. aR: metre, lat, height over the road, metres along the profile */
export const LONG_VS = NORTH + /* glsl */`in vec4 aR; in float aM; out vec3 vP, vN; out vec4 vR; out float vM; void main() { vec3 p = position; float base = p.y - aR.z; if (aR.x > ${glf(AT.slab - 14)} && aR.x < ${glf(AT.lip + 8)}) { float up = mix(-base, 0., uUp); p.y += up; base += up; } vP = p; vN = normal; vR = aR; vM = aM; gl_Position = lay(p, max(base, 0.)); }`;
export const LONG_FS = NORTH + /* glsl */`
in vec3 vP, vN; in vec4 vR; in float vM; in float vH; out vec4 o; uniform sampler2D uIce; uniform float uPulse;
void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN + 1e-5); if (dot(N, V) < 0. && vM > .5) N = -N; vec2 q = vec2(vR.x + uWrap.x, vR.w); vec4 n0 = texture(uNoise, q / 2.3), n1 = texture(uNoise, q / 9.1 + .3), n2 = texture(uNoise, q / 37.); vec3 G = groundAt(vR.x, clamp(vR.y, -16., 16.)) * exp(-max(vR.z, 0.) / 5.), north = northAt(vP.xz + uWrap.yz), col, g = vec3(0.); int m = int(vM + .5);
  if (m == 0) { N = normalize(N + vec3(n0.b - .5, 0., n0.a - .5) * .55 * exp(-D * .03) + vec3(n1.b - .5, 0., n1.a - .5) * .5); col = snowCol(n0.r * .4 + n1.r * .6) * (nightOn(vP, N, north) + G * .8) * .92; col += (glint(vP, V, D) * (north * .5 + uSunCol * .3 + heads(vP, V) + .02) * 2.4) * step(.5, uFine) + uSunCol * vec3(.10, .055, .040) * pow(sat(dot(-V, uSun)), 3.) * sat(1. - N.y) * uDawn; }
  else {
    float nv = sat(dot(N, V)), F = pow(1. - nv, 4.), cave = float(m == 2); vec3 T = normalize(vec3(-N.z, 0., N.x) + 1e-4); vec2 sh = vec2(dot(V, T), V.y) / (.35 + nv); vec3 i0 = texture(uIce, q / 19.).rgb, i1 = texture(uIce, (q - sh * .7) / 19.).rgb, i2 = texture(uIce, (q - sh * 2.2) / 41. + .37).rgb; float cloud = texture(uNoise, (q - sh * 1.4) / 7.3).r * .6 + texture(uNoise, (q - sh * 2.6) / 15.).r * .4;
    float deep = smoothstep(.30, .78, cloud), run = pow(.5 + .5 * sin(q.x * .055 - uPulse), 5.), along = (vR.x - ${glf(AT.cave)}) / ${glf(AT.out - AT.cave)}, low = exp(-max(vR.z, 0.) * .30); vec3 tone = m == 2 ? mix(mix(vec3(.05, .42, .95), vec3(.04, .72, .82), smoothstep(.15, .5, along)), vec3(.40, .26, 1.05), smoothstep(.62, .95, along)) : vec3(.07, .60, .95); float heart = m == 2 ? (.012 + .16 * deep * deep * deep + (.10 + .95 * run) * deep * deep * (.22 + .62 * low)) * 1.30 : (.02 + .36 * deep * deep * deep) * (.18 + 1.1 * low);
    N = normalize(N + (T * (n1.b - .5) + vec3(0., n1.a - .5, 0.)) * .8 + (T * (n0.b - .5) + vec3(0., n0.a - .5, 0.)) * .35); vec3 L = nightOn(vP, N, north * (1. - cave)) + G * .7; g = tone * heart * mix(1., .55, uDawn) + mix(tone, vec3(.8, .95, 1.), .4) * (i1.g * .30 + i2.g * .20) * (.25 + heart); col = vec3(.09, .22, .30) * L * (.6 + .7 * n1.r) + L * vec3(.62, .78, .86) * (i0.r * .40 + i1.g * .16);
    vec3 R = reflect(-V, N); col += (mix(skyBase(vec3(R.x, abs(R.y), R.z)) + north * .12 * step(0., R.y), tone * .30 * (.4 + run), cave) + G * .3) * (.05 + .55 * F); if (m == 1) { float top = smoothstep(.45, .8, N.y); col = mix(col, snowCol(n1.r) * (nightOn(vP, N, north) + G * .5) * .9, top); g *= 1. - top; }
  }
  col = haze(col, g, vP); o = vec4(sane(col), uMir > .5 ? vH : 1.);
}`;

/* ------------------------------------------------------------------ things. Material numbers: dev/race-to-sunrise/r5/things.py */
export const PROP = NORTH + /* glsl */`
void propMore(int m, vec2 k, vec2 f, vec3 V, vec3 N, float D, float seed, float wake, float nz, inout vec3 alb, inout vec3 g, inout float gloss) {
  vec2 w = vP.xz + uWrap.yz; vec3 north = northAt(w), tint = vC; vec4 n1 = texture(uNoise, f / 3.1 + seed); float lies = m == 54 ? smoothstep(.12, .52, N.y + (nz - .5) * .5) : smoothstep(.42, .72, N.y + (nz - .5) * .35), lamp = mix(1., .45, uDawn); gloss = .25; bool white = m == 50;
  if (m == 51) {                                                  /* ice: clouds and cracks lie deeper than its skin, and light comes out of the clefts */
    float nv = sat(dot(N, V)), S = .055; vec3 i1 = (vP + vec3(uWrap.y, 0., uWrap.z) - V * .9 / (.35 + nv)) * S, i2 = (vP + vec3(uWrap.y, 0., uWrap.z) - V * 2.4 / (.35 + nv)) * S * .6; float cloud = texture(uNoise, i1.xy + i1.z * .7).r * .6 + .4 * nz, vein = 0.; if (D < 95.) { cloud = mix(cloud, cloud - .4 * nz + texture(uNoise, i2.zy + i2.x * .6).r * .4, smoothstep(95., 70., D)); float v1 = abs(texture(uNoise, i1.zy * vec2(.62, .30) + i1.x * .5).b - .5); vein = smoothstep(.024 + fwidth(v1) * 1.4, .0, v1) * .8 * smoothstep(.42, .66, cloud) * smoothstep(95., 40., D); }
    float cleft = 1. - vA, heart = (.5 + .5 * k.x) * (.10 + 2.6 * cleft * cleft + .75 * smoothstep(.36, .76, cloud)) * (.92 + .08 * sin(uTime * .5 + vP.x * .2)); g = tint * heart * .36 * mix(1., .75, uDawn) + vec3(.55, .80, .92) * vein * (uAmb + north * .5 + tint * heart * .3); alb = vec3(.13, .26, .34) * (.7 + .6 * cloud); gloss = 1.3; lies = smoothstep(.58, .84, N.y + (nz - .5) * .3); g *= 1. - lies; g += alb * uSunCol * pow(sat(dot(-V, uSun)), 3.) * .25;
  }
  else if (m == 52) { float gr = smoothstep(.10, .0, abs(fract(f.x / .24) - .5) - .40 + .0) , old = texture(uNoise, vec2(f.x * 1.7, f.y * .13) + seed).r; alb = (tint * .55 + .004) * mix(.42, 1., smoothstep(.47, .40, abs(fract(f.x / .24) - .5))) * (.55 + .8 * old); }
  else if (m == 53) { alb = mix(vec3(.050, .056, .072), vec3(.12, .125, .14), n1.r) * (.6 + .8 * nz); if (vP.y > 14. || D > 900.) { vec4 far_ = texture(uNoise, w / 430.), mid = texture(uNoise, w / 97.); lies = smoothstep(.52, .74, N.y + (far_.r - .5) * .5 + (mid.r - .5) * .35); alb = mix(vec3(.040, .048, .066), vec3(.085, .092, .11), mid.r); } }
  else if (m == 54) { alb = mix(vec3(.010, .026, .024), vec3(.030, .062, .046), nz); gloss = .1; }
  else if (m == 55) { float y = k.y, in_ = exp(-(y + .45) * (y + .45) * 2.6); g = tint * (.30 + 1.35 * in_) * wake * lamp * (.94 + .06 * sin(uTime * 2.1 + seed * 40.)); alb = tint * .25; lies *= .85; g *= 1. - lies; }
  else if (m == 56) { g = vec3(6.2, 2.75, .72) * wake * (.88 + .12 * sin(uTime * 9. + seed * 70.) * sin(uTime * 5.3 + seed * 31.)) * lamp; alb = vec3(.1); lies = 0.; }
  else if (m == 57) { float wv = sin(k.x * 5. - uTime * 7. + seed * 20.); alb = vec3(.62, .035, .020) * (.75 + .25 * wv); g = alb * (.10 + north * .3); lies = 0.; }
  else if (m == 58) alb = vec3(.058, .036, .024) * (.55 + .9 * texture(uNoise, f * vec2(2.3, .21) + seed).r);
  else if (m == 59) { vec2 q = f / vec2(.86, .42); q.x += .5 * mod(floor(q.y), 2.); vec2 e = abs(fract(q) - .5); float j = smoothstep(.5, .45, e.x) * smoothstep(.5, .42, e.y); alb = mix(vec3(.085, .080, .082), vec3(.17, .155, .145), h21(floor(q))) * mix(.45, 1., mix(.75, j, exp(-D * .02))) * (.65 + .7 * nz); float rime = smoothstep(9., .5, vP.y) * smoothstep(.40, .62, n1.r + nz * .3); alb = mix(alb, snowCol(nz) * .8, rime * .6); }
  else if (m == 60) alb = mix(vec3(.085, .062, .050), vec3(.24, .20, .17), smoothstep(.2, .7, nz + k.y * .3));
  else if (m == 61) { float x = -k.x * sign(vR.y) * 3.2, a = abs(fract(x * .5 - abs(k.y) * .42) - .5); alb = vec3(.02); g = vec3(1.7, .56, .08) * smoothstep(.20, .23, a) * .85 * wake * mix(1., .5, uDawn); lies = 0.; }
  if (white) { lies = 1.; g = vec3(0.); } vec3 sn = snowCol(nz) * .92; alb = mix(alb, sn, lies); g += alb * (north * (.20 + .80 * sat(N.y * .5 + .5)) * .55 + heads(vP, N)) * (.35 + .65 * vA); if (lies > .5) { gloss = .05; if (uFine > .5 && D < 34.) g += glint(vP, V, D) * (north * .5 + uSunCol * .3 + heads(vP, V) + .02) * 2.2; g += uSunCol * vec3(.10, .055, .040) * pow(sat(dot(-V, uSun)), 3.) * (1. - N.y) * uDawn; }
}`;

/* ------------------------------------------------------------------ the sky */
export const SKY_FS = NORTH + OUT + /* glsl */`
in vec3 vD;
float stars(vec3 d) { float s = 0.; for (int k = 0; k < 2; k++) { float z = k == 0 ? 74. : 160.; vec3 q = d * z, c = floor(q), f = fract(q) - .5; float h = h31(c + float(k) * 71.); vec3 j = (vec3(fract(h * 57.), fract(h * 131.), fract(h * 251.)) - .5) * .5; float r = length(f - j), w = max(fwidth(q.x) + fwidth(q.y), .10); s += step(k == 0 ? .955 : .935, h) * smoothstep(w * 1.2, 0., r) * (.3 + 2.6 * pow(fract(h * 877.), 5.)) * (.75 + .25 * sin(uTime * (1.5 + 3. * fract(h * 97.)) + h * 900.)); } return s; }
void main() {
  vec3 d = normalize(vD); d.y = max(d.y, 0.); vec3 c = skyBase(d); float az = atan(d.x, -d.z), veil = texture(uNoise, vec2(az * .35 + uDance * .0030, d.y * .7 - uDance * .001)).r * .6 + texture(uNoise, vec2(az * 1.1 - uDance * .0042, d.y * .4 + .4)).r * .4; veil = smoothstep(.40, .80, veil) * smoothstep(.0, .06, d.y) * smoothstep(.85, .15, d.y);
  if (uStars > .01 && d.y > .02) c += stars(d) * uStars * smoothstep(.02, .22, d.y) * vec3(.78, .88, 1.15) * (1. - .6 * sat(veil * uNorth));
  c += mix(uAurA, uAurB, smoothstep(.05, .34, d.y)) * veil * .10 * uNorth; c += (uAurA * .7 + uAurB * .3) * exp(-d.y * 7.) * .030 * uNorth;
  if (uDawn > .001) {                                             /* a cold morning: ice hangs in the air, so the sun wears a ring, a pillar, and two companions */
    float w1 = texture(uNoise, vec2(az * .9 + 3.1, d.y * 3.4)).r, w2 = texture(uNoise, vec2(az * 2.6 + d.y * 1.9, d.y * 9.)).r, ci = smoothstep(.42, .82, w1 * .62 + w2 * .38) * smoothstep(.02, .16, d.y) * smoothstep(.95, .35, d.y); c = mix(c, uCloudLit * (.35 + .65 * exp(-acos(clamp(dot(d, uSun), -1., 1.)) * 1.6)) + skyBase(d) * .6, ci * .55 * uDawn);
    float m = clamp(dot(d, uSun), -1., 1.), a = acos(m), R = .285; vec2 q = vec2(dot(d, normalize(vec3(-uSun.z, 0., uSun.x))), d.y - uSun.y); float t = (a - R) / .020, ring = exp(-t * t) * .8 + smoothstep(0., 1., t) * exp(-(a - R) * 9.) * .30; vec3 hue = mix(vec3(1.25, .62, .36), vec3(.62, .82, 1.15), smoothstep(-1.2, 1.4, t));
    float dog = exp(-pow((abs(q.x) - R * 1.03) / .030, 2.)) * exp(-q.y * q.y / .0011) + .55 * smoothstep(R, R + .02, abs(q.x)) * exp(-(abs(q.x) - R) * 16.) * exp(-q.y * q.y / .00016); vec3 dogc = mix(vec3(1.7, .74, .32), vec3(1.0, 1.1, 1.3), smoothstep(R * .98, R * 1.12, abs(q.x)));
    float pillar = exp(-q.x * q.x / .00045) * exp(-abs(q.y) * 7.5) * .55, core = exp(-a * a * 90.) * .55; c += uSunCol * uDawn * (hue * ring * .105 + dogc * dog * .60 + vec3(1., .82, .62) * (pillar * .16 + core * .10)); c += uSunCol * 1.7 * smoothstep(.99925, .99945, m) * uDawn;
  }
  vec3 h = hazeCol(vec3(d.x, 0., d.z), uCam + d * 900.); float f = exp(-d.y * mix(15., 11., uHaze.z)) * mix(.90, .45, uHaze.z) * (1. - .85 * step(.01, uTun)); c = mix(c, h, f) * (1. + .7 * uTun); o = vec4(sane(c), uMir > .5 ? 2e3 : 1.);
}`;

/* Curtains of light: ribbons that hang in great folds; where a fold turns its edge to us the light adds up. iA: middle (far ones: angle round the camera; near ones: metres before the lip), half width, distance, phase. iB: hem, height, depth of the folds, strength. iC: 1 near, 0 far */
export const CURTAIN_VS = NORTH + /* glsl */`
in vec4 iA, iB; in vec2 iC; uniform vec4 uLip; out vec2 vQ; out float vEdge, vPow, vPh, vEnd, vNear, vDist;
vec2 way(float s) { float a = s * 3.1 + iA.w, t = uDance; vec2 c = vec2(s * iA.y, 0.); c.x += iB.z * (sin(a * 2.3 + t * .11) * .20 + sin(a * 5.3 - t * .17 + iA.w) * .10 + sin(a * 10.7 + t * .29) * .022); c.y += iB.z * (cos(a * 1.7 - t * .09) * 1.1 + sin(a * 4.1 + t * .14) * .55 + cos(a * 9.1 - t * .23) * .10); return c; }
void main() {
  float s = position.x * 2. - 1., e = .004; vec2 c = way(s), u = normalize(way(s + e) - way(s - e)), X, Z, O; 
  if (iC.x > .5) { X = vec2(uLip.w, uLip.z); Z = vec2(uLip.z, -uLip.w); O = uLip.xy + Z * iA.x; } else { float sa = sin(iA.x), ca = cos(iA.x); X = vec2(ca, sa); Z = vec2(sa, -ca); O = uCam.xz + Z * iA.z; }
  vec2 at = O + X * c.x + Z * c.y, U = X * u.x + Z * u.y, eye = normalize(at - uCam.xz); vEdge = U.x * eye.y - U.y * eye.x; vEnd = smoothstep(1., .62, abs(s)); vPow = iB.w; vPh = iA.w; vQ = vec2(s * iA.y * (iC.x > .5 ? 7. : 1.), position.y); vNear = iC.x;
  float hem = iB.x + iB.z * .20 * sin(s * 5. + uDance * .13 + iA.w * 2.) * (1. - iC.x); vec3 w = vec3(at.x, hem + position.y * iB.y, at.y); vDist = length(at - uCam.xz); gl_Position = lay(w, 0.); if (iC.x < .5) gl_Position.z = gl_Position.w * .99995;
}`;
export const CURTAIN_FS = NORTH + /* glsl */`
in vec2 vQ; in float vEdge, vPow, vPh, vEnd, vNear, vDist, vH; out vec4 o;
void main() {
  float edge = abs(vEdge), thick = min(1. / max(edge, .22), 3.4) * smoothstep(.02, .36, edge), x = vQ.x, t = uDance, v = vQ.y;
  vec4 a = texture(uNoise, vec2(x * .0030 + t * .0042, vPh * .37)), b, c; float lean = x + v * 46. * (a.r - .5) * (1. - vNear); b = texture(uNoise, vec2(lean * .013 - t * .0085, vPh * .71 + v * .015)); c = texture(uNoise, vec2(lean * .046 + t * .017, vPh * .13 + v * .03)); v -= .14 * (a.r * .6 + b.r * .4 - .2) * (1. - vNear) + .03 * c.r; float rays = smoothstep(.34, .72, b.r * .44 + c.g * .30 + c.r * .26), tall = .26 + .95 * smoothstep(.30, .72, a.g * .5 + b.g * .5), patchy = mix(.16 + 1.25 * smoothstep(.36, .66, a.r), 1., vNear), u = v / tall;
  float hem = smoothstep(.0, .045 + .07 * c.r, v), body = hem * (exp(-u * 3.6) * (.16 + 1.05 * rays) + exp(-v * 18.) * (.25 + .45 * rays)), top = smoothstep(1., .72, v); vec3 light = mix(mix(uAurA, uAurB, smoothstep(.10, .62, u + (a.b - .5) * .35)), uAurC, exp(-max(v, 0.) * 22.) * .85) * (body + hem * exp(-v * 30.) * .55);
  float wave = pow(.5 + .5 * sin(x * .015 - t * .55 + vPh * 3.), 8.) + .7 * pow(.5 + .5 * sin(x * .0235 + t * .43 + vPh), 10.); light *= 1. + uRace * (1.5 * wave - .25); light *= thick * patchy * vEnd * top * vPow * uNorth * mix(1., smoothstep(1.5, 26., vDist), vNear); if (vNear > .5) light *= .55 + .45 * rays;
  light /= 1. + .62 * dot(light, vec3(.25, .6, .15)); o = vec4(sane(light), 0.);
}`;

/* reindeer: aKey.x says which leg, aKey.y how far it swings. iA: place, heading. iB: size, where in its stride, tint */
export const DEER_VS = /* glsl */`
in float aMat, aAO; in vec2 aKey; in vec4 iA; in vec3 iB; uniform float uStride; out vec3 vP, vN; out vec2 vK; out float vT, vA;
void main() {
  float ph = uStride + iB.y * 6.283, w = max(aKey.y, 0.), leg = aKey.y > -.5 ? floor(aKey.x * 1.5 + 2.) : 0., a = sin(ph + (leg < 1.5 ? 0. : 2.5) + mod(leg, 2.) * .7) * .85 * step(-.5, aKey.y); vec3 p = position; float top = 1.14, dz = p.z; float ys = top - p.y; if (w > 0.) { float c = cos(a), s = sin(a), zc = leg < 1.5 ? -.52 : .72; p.z = zc + (dz - zc) * c - ys * s; p.y = top - (ys * c + (dz - zc) * s) + max(cos(ph + (leg < 1.5 ? 0. : 2.5) + mod(leg, 2.) * .7), 0.) * w * .28; }
  float hop = abs(sin(ph * .5 + .6)) * .22; p.y += hop; p.y += p.z * -.10 * sin(ph + .8); p *= iB.x; float c = cos(iA.w), s = sin(iA.w); vP = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; vN = vec3(c * normal.x - s * normal.z, normal.y, s * normal.x + c * normal.z); vK = aKey; vT = iB.z; vA = aAO; gl_Position = lay(vP, 0.);
}`;
export const DEER_FS = NORTH + /* glsl */`
in vec3 vP, vN; in vec2 vK; in float vT, vA, vH; out vec4 o;
void main() { if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN + 1e-5); vec3 alb = mix(vec3(.10, .072, .056), vec3(.30, .26, .23), vT) * (.7 + .5 * sat(N.y + .3)); vec3 north = northAt(vP.xz); float rim = pow(1. - sat(dot(N, V)), 2.5) * (.35 + .65 * sat(dot(-V, uSun))); vec3 c = haze(alb * nightOn(vP, N, north), uSunCol * vec3(.22, .13, .085) * rim, vP); o = vec4(sane(c), uMir > .5 ? vH : 1.); }`;
