// Every shader of the red canyon. They stand on the chunks AIR and LAY of shaders.js (sky, haze, light of lamps on the ground).
//   DESERT  what makes this road: headlights that find rock and sand, the fire of the train running along them, and the first sunlight that comes down the cliffs from above
//   ROCK    walls, towers, table mountains and arches (rocks.bin)      LAND   sand beside the road, tunnel rock      ROAD   dry asphalt with blown sand
//   THING   everything people built (things.bin): wood, iron, stone, lamps, the train       SKY, STAR   the night, the Milky Way, dawn, the sun
import { glf } from '../../util.js';
import { CARS } from '../../shaders.js';

export const LAMPS = 3;                                           // cars whose headlights reach rock and things: the player and the two nearest others

export const DESERT = /* glsl */`
uniform sampler2D uCliff, uSand; uniform vec4 uLampAt[${LAMPS}], uLampTo[${LAMPS}], uTrain, uFire; uniform vec3 uTrainCol, uFireCol, uStarCol; uniform float uDust;
const vec3 STARDIR = vec3(-.36, .80, .48);
/* headlights: a hard core and a wide soft skirt; w of uLampAt is the strength */
vec3 lamps(vec3 P, vec3 N) {
  vec3 sum = vec3(0.);
  for (int i = 0; i < ${LAMPS}; i++) {
    vec4 A = uLampAt[i]; if (A.w < .01) continue; vec3 r = P - A.xyz; float f = dot(r, uLampTo[i].xyz); if (f < .3 || f > 260.) continue;
    float d2 = dot(r, r), side = (d2 - f * f) / (f * f + 1.), k = .95 * exp(-side * 26.) + .30 * exp(-side * 3.6) + .055 * exp(-side * .55); k *= 1. / (1. + d2 * .00055) * exp(-f * .006) * smoothstep(.3, 3., f);
    sum += vec3(1.32, 1.02, .72) * A.w * k * (.18 + .82 * sat(-dot(N, r) / sqrt(d2) * 1.25));
  }
  return sum;
}
/* the train beside the road, in metres of the road: q = (lat, height, s). Fire shines through its slats: bars of light run over whatever it passes */
vec3 trainLight(vec3 q) {
  if (uTrain.w < .01) return vec3(0.); float in_ = smoothstep(uTrain.x - 9., uTrain.x + 3., q.z) * smoothstep(uTrain.y + 9., uTrain.y - 3., q.z), d = abs(q.x - uTrain.z), t = q.z - uTrain.y;
  float slats = .55 + .45 * smoothstep(-.35, .5, sin(t * .74) + .55 * sin(t * .213 + 1.)), h = q.y - 2.6; return uTrainCol * uTrain.w * in_ * mix(slats, .75, smoothstep(6., 26., d)) * 26. / (16. + d * d + h * h * 1.4);
}
/* first light: everything above uFire.x (metres) stands in the sun */
float fireAt(vec3 P) { if (uFire.z < .01) return 0.; float n = texture(uNoise, (P.xz + uWrap.yz) / 420.).r - .5; return smoothstep(uFire.x - uFire.y, uFire.x + uFire.y, P.y + n * uFire.y * 1.6) * uFire.z; }
/* the gorge is deep: blue air lies in it */
vec3 deep(vec3 c, vec3 P) { float k = smoothstep(-14., -150., P.y); return mix(c, (uHazeA * .55 + uHazeB * .25 + uFireCol * uFire.z * .010) * (.75 + .5 * texture(uNoise, P.xz / 300. + uTime * .004).r), k * .62); }
vec3 night(vec3 N, float up) { return uAmb * .55 * (.30 + .70 * up) + uStarCol * (.5 + .5 * dot(N, STARDIR)) * (.5 + .5 * dot(N, STARDIR)); }
`;

const OUT = 'out vec4 o;\n#define OUT(c) o = vec4(sane(c), 1.);\n';

/* ------------------------------------------------------------------ rock. iA place and heading, iB size and height of the road below, iC tint and seed, iD (s, lat, side, how much it bends with the road) */
export const ROCK_VS = /* glsl */`
in float aAO; in vec2 aKey; in vec4 iA, iB, iC, iD; out vec3 vP, vN, vL, vG, vR; out vec4 vC; out vec2 vK; out float vA;
void main() {
  vec3 p = position * iB.xyz, n = normalize(normal / iB.xyz + 1e-5); vL = p; vG = n; float bend = iD.w * p.z; p.x += .5 * bend * p.z; n = normalize(vec3(n.x, n.y, n.z - n.x * bend)); float c = cos(iA.w), s = sin(iA.w);
  vP = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; vN = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z); vK = aKey; vA = aAO; vC = iC; vR = vec3(iD.y + p.x * iD.z, vP.y - iB.w, iD.x - p.z * iD.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;
export const ROCK_FS = DESERT + OUT + /* glsl */`
in vec3 vP, vN, vL, vG, vR; in vec4 vC; in vec2 vK; in float vA;
void main() {
  vec3 V = uCam - vP; float D = length(V); V /= D; vec3 G = normalize(vN + 1e-5), g = normalize(vG + 1e-5), A = abs(g); A *= A; A *= A; A.xz /= A.x + A.z + 1e-3;
  float steep = 1. - smoothstep(.50, .82, G.y), near = smoothstep(70., 14., D);
  // broken stone in three sizes, laid on the two upright sides of the piece
  vec2 ux = vec2(vL.z * sign(g.x), -vL.y), uz = vec2(-vL.x * sign(g.z), -vL.y), so = vec2(vC.a * 7.3, vC.a * 3.1);
  vec3 c1 = texture(uCliff, ux / 41. + so).rgb * A.x + texture(uCliff, uz / 41. + so + .4).rgb * A.z, c2 = texture(uCliff, ux / 12.3 + so.yx).rgb * A.x + texture(uCliff, uz / 12.3 + .2).rgb * A.z, c3 = vec3(.5, .5, .6);
  if (near > .01 && uFine > .5) c3 = mix(c3, texture(uCliff, ux / 3.4 + .7).rgb * A.x + texture(uCliff, uz / 3.4 + .1).rgb * A.z, near);
  vec2 sl = (c1.rg - .5) * .9 + (c2.rg - .5) * 1.25 + (c3.rg - .5) * 1.1; vec3 T = normalize(vec3(G.z, 0., -G.x) + 1e-5), N = normalize(G + (-T * sl.x - vec3(0., 1., 0.) * sl.y) * steep * 1.15);
  // the beds: iron red, orange, a pale band, dark seams. Key 1 says which bed, so every wall carries the same pile
  float y = vL.y / max(vC.b, .05), bn = texture(uNoise, vec2(.13, y / 23.)).r, fn = texture(uNoise, vec2(vL.z / 260. + vL.x / 240., y / 6.1)).r, t = sat(.5 + .42 * vK.y + (bn - .5) * .9 + (fn - .5) * .55);
  vec3 alb = mix(vec3(.21, .050, .022), vec3(.46, .150, .058), smoothstep(.10, .62, t)); alb = mix(alb, vec3(.60, .275, .125), smoothstep(.66, .95, t)); alb = mix(alb, vec3(.62, .36, .20), smoothstep(.58, .74, bn) * .55);
  float st = texture(uNoise, vec2(vL.z + vL.x * .7, y * .12) / 19. + vC.a).r; if (uFine > .5) st = st * .7 + texture(uNoise, vec2(vL.z + vL.x * .7, y * .2) / 5.1).r * .3; alb *= mix(vec3(1.), vec3(.40, .30, .34), smoothstep(.52, .70, st) * steep * .62);                                    // dark varnish that ran down with the rain
  float shade = mix(1., c1.b * 1.55, .55) * mix(1., c2.b * 1.6, .75) * mix(1., c3.b * 1.6, .6 * near); alb *= mix(1., shade, steep); alb *= 1. + .55 * max(vK.x, 0.) * steep + .45 * min(vK.x, 0.);
  // sand lies wherever it can
  float lie = 1. - steep; if (lie > .01) { vec3 sa = texture(uSand, vP.xz / 5.3).rgb; alb = mix(alb, mix(vec3(.40, .175, .080), vec3(.56, .285, .145), sa.b) * (.55 + .75 * sa.b), lie); N = normalize(N + vec3(sa.r - .5, 0., sa.g - .5) * -.8 * lie * smoothstep(90., 20., D));
    float big = smoothstep(9., 26., length(vL.xz)); if (big > .01) { vec4 q1 = texture(uNoise, vP.xz / 47. + vC.a), q2 = texture(uNoise, vP.xz / 13.), q3 = texture(uSand, vP.xz / 29.); float run = texture(uNoise, vec2(atan(vL.x, vL.z) * 5.5 + vC.a, length(vL.xz) / 210.)).r; alb *= mix(1., (.55 + .75 * run) * (.70 + .55 * q1.r) * (.55 + .8 * q3.b), lie * big); alb = mix(alb, vec3(.30, .100, .046) * (.6 + .8 * q2.r), smoothstep(.52, .70, q1.g * .5 + q2.r * .5) * lie * big * .7); N = normalize(N + (vec3(q1.b - .5, 0., q1.a - .5) * 1.7 + vec3(q2.b - .5, 0., q2.a - .5) * 1.4 + vec3(q3.r - .5, 0., q3.g - .5) * 2.0) * lie * big);
      vec3 q4 = texture(uSand, vP.xz / 83. + .37).rgb; alb *= mix(1., .50 + .95 * q4.b, lie * big); N = normalize(N + vec3(q4.r - .5, 0., q4.g - .5) * 2.6 * lie * big); }                                      // scree of the big ones: runnels, blocks, darker rock that looks through
  }
  alb *= vC.r; float up = N.y * .5 + .5, ao = vA * vA * .85 + .15, fire = fireAt(vP), dl = sat(dot(N, uSun)) * smoothstep(-.10, .22, dot(G, uSun));
  vec3 L = night(N, up) * ao + lamps(vP, N) * mix(ao, 1., .55) + trainLight(vR) * (.35 + .65 * sat(-N.x * 0. + .6)) * mix(ao, 1., .4) + groundAt(vR.z, clamp(vR.x, -15.5, 15.5)) * exp(-max(vR.y, 0.) / 7.) * exp(-max(abs(vR.x) - 15., 0.) * .10) * (.8 - .3 * N.y) * ao * 1.2;
  L += uFireCol * dl * fire * mix(ao, 1., .5) + uFireCol * vec3(.16, .075, .055) * uFire.z * (.55 - .45 * N.y) * ao * smoothstep(uFire.x - 40., uFire.x + 60., vP.y);                                                                          // and what the lit rock around throws back
  vec3 gl = vec3(0.); if (near > .05 && uFine > .5) { vec3 id = floor(vL * 19.); float k = h31(id); if (k > .992) gl = lamps(vP, V) * alb * 7. * steep * near * (1. - uFire.z * .85) * pow(h31(id + 7.), 3.) * step(.5, fract(k * 911. + dot(V, vec3(31., 17., 23.)))); }           // mica that glitters in the headlights
  OUT(deep(haze(alb * L, gl, vP), vP))
}`;

/* ------------------------------------------------------------------ long skins in metres of the road: sand beside it, the rock of the tunnel, stone walls, steel rails. aR (s, lat, height, metres round the profile), aM what it is */
export const LONG_VS = /* glsl */`in vec4 aR; in float aM, aO; out vec3 vP, vN; out vec4 vR; out float vM, vO; void main() { vP = position; vN = normal; vR = aR; vM = aM; vO = aO; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
export const LONG_FS = (tunnel) => `#define TUN ${glf(tunnel + 10)}\n` + DESERT + OUT + /* glsl */`
in vec3 vP, vN; in vec4 vR; in float vM, vO;
void main() {
  int m = int(vM + .5); float s = vR.x, l = vR.y, h = vR.z, v = vR.w, sw = s + uWrap.x; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 G = normalize(vN + 1e-5), N = G, alb = vec3(.2), g = vec3(0.); float ao = vO, gloss = 0.;
  vec4 n1 = texture(uNoise, vec2(l, sw) / 23.), n2 = texture(uNoise, vec2(l, sw) / 91. + .3); float near = smoothstep(60., 12., D);
  if (m == 0) {                                                                                        // sand and gravel
    vec3 a = texture(uSand, vec2(l, sw) / 7.).rgb, b = texture(uSand, vec2(sw, l) / 2.6 + .3).rgb; float sh = mix(a.b, b.b, .5 * near), gravel = smoothstep(.44, .62, n1.r * .6 + n2.r * .5);
    alb = mix(vec3(.42, .185, .085), vec3(.58, .300, .155), smoothstep(.35, .65, n2.r)) * (.45 + .95 * sh); alb = mix(alb, vec3(.24, .115, .070) * (.4 + 1.2 * sh), gravel * .75);
    vec2 k = ((a.rg - .5) * 1.1 + (b.rg - .5) * 1.0 * near) * smoothstep(120., 30., D); N = normalize(G - vec3(k.x, 0., k.y));
    float bank = smoothstep(.46, .60, texture(uNoise, vec2(sw / 47., l / 9. - uTime * .05)).r); alb *= .86 + .28 * bank;
  } else if (m == 1 || m == 2) {                                                                       // 1 rock of the tunnel, 2 dressed stone
    vec2 q = m == 1 ? vec2(sw, v) : vec2(sw, h + v * .4); vec3 a = texture(uCliff, q / 11.).rgb, b = texture(uCliff, q / 3.1 + .3).rgb; vec2 k = (a.rg - .5) * 1.2 + (b.rg - .5) * near; vec3 T = normalize(cross(G, vec3(0., 1., .01)));
    if (m == 1) { alb = mix(vec3(.20, .055, .028), vec3(.44, .155, .070), n1.r * .6 + .4 * texture(uNoise, vec2(sw / 300., h / 5.)).r) * (.35 + 1.15 * a.b) * (.55 + .8 * b.b); N = normalize(G + (T * k.x - cross(T, G) * k.y) * 1.1); float vein = smoothstep(.016, .0, abs(texture(uNoise, vec2(sw / 61., v / 9. + sw / 40.)).r - .5)) * smoothstep(.56, .66, texture(uNoise, vec2(sw / 23., v / 19.)).r); alb = mix(alb, vec3(.60, .38, .16), vein * .8); gloss = vein * 5.; }
    else { vec2 c = vec2(sw / 1.9 + .5 * mod(floor(h / .52), 2.), h / .52), f = abs(fract(c) - .5); float j = smoothstep(.5, .46, f.x) * smoothstep(.5, .40, f.y), r = h21(floor(c)); alb = mix(vec3(.34, .215, .150), vec3(.52, .355, .250), r) * (.45 + .85 * b.b) * mix(.45, 1., mix(.85, j, exp(-D * .02))); N = normalize(G + T * k.x * .5); }
  } else if (m == 3) {                                                                                 // a rusty guard rail with a strip of small reflectors
    float r = texture(uNoise, vec2(sw / 11., v / 3.1)).r * .7 + n2.g * .3; alb = mix(vec3(.150, .118, .105), vec3(.175, .070, .034), smoothstep(.40, .62, r)); gloss = 1.7; float a = abs(fract(s / 4.) - .5) * 4.; alb *= mix(.45, 1., smoothstep(.03, .06, a));
  } else if (m == 4) { alb = vec3(.14, .075, .042) * (.5 + .9 * texture(uNoise, vec2(sw / 9., v * 1.7)).r) * mix(1., .4, smoothstep(.47, .5, abs(fract(v / .42) - .5))); }                       // planks
  else if (m == 5) {                                                                                   // the railway: ballast, sleepers, and the light on two rails (l - the middle of the track is v)
    vec3 b = texture(uSand, vec2(v, sw) / 1.9).rgb; alb = vec3(.20, .135, .105) * (.3 + 1.3 * b.b); float tie = step(abs(fract(s / .85) - .5), .17) * step(abs(v), 1.75); alb = mix(alb, vec3(.105, .058, .034) * (.6 + .7 * b.b), tie * smoothstep(120., 40., D)); N = normalize(G - vec3(b.r - .5, 0., b.g - .5) * (1. - tie));
    float px = fwidth(v) * .7 + .001, rl = smoothstep(.075 + px, .075 - px * .3, abs(abs(v) - 1.05)) * min(1., .075 / px + .15); alb = mix(alb, vec3(.24, .20, .19), rl); gloss = rl * 2.2; N = normalize(mix(N, G, rl));
  }
  float up = N.y * .5 + .5, fire = fireAt(vP), wide = abs(l);
  vec3 lamp = groundAt(s, clamp(l, -16.5, 16.5)) * exp(-max(h, 0.) / 7.) * exp(-max(wide - 16., 0.) * .09), hd = lamps(vP, N); if (m == 1) { float a = fract((s - TUN) / 14. + .5) - .5; lamp *= .30 + 1.5 * exp(-a * a * 26.); }                                                        // pools of light around every timber set
  vec3 L = night(N, up) * ao * (1. - uTun) + lamp * (.9 - .25 * N.y * (m == 1 ? 1. : 0.)) * mix(ao, 1., .5) + hd * mix(ao, 1., .5) + trainLight(vec3(l, h, s)) * mix(ao, 1., .4) + uFireCol * sat(dot(N, uSun)) * smoothstep(-.02, .06, dot(G, uSun)) * fire;
  if (gloss > 0.) { vec3 R = reflect(-V, N); float F = .06 + .6 * pow(1. - sat(dot(N, V)), 5.); g += (skyBase(vec3(R.x, abs(R.y), R.z)) * (1. - uTun) + lamp * .5 + trainLight(vec3(l, h, s)) + hd * .4) * F * gloss * .35; }
  if (m == 3) { float a = fract(s / 8.), e = length(vec2((a - .5) * 8., (h - .60))); float r = smoothstep(.055 + D * .0011, .02, e); g += (l > 0. ? vec3(1.5, .42, .06) : vec3(1.25, 1.2, 1.1)) * r * (dot(lamps(vP, V), vec3(.45)) * 7. + .05) * (1. - .7 * uDawn); }
  OUT(haze(alb * L, g, vP))
}`;

/* ------------------------------------------------------------------ the road: asphalt bleached by the sun, sand that blows over it, drifts that catch a wheel */
/** road: start, finish, pools (here: sand drifts [s, lat, length, width]), ramp [from, to]: planks. extra: GLSL of a road that lays something else on it (alb, sand, s, l, e, hw, D). */
export const roadFS = ({ start, finish, pools, ramp, extra = '' }) => DESERT + OUT + /* glsl */`
in vec3 vP, vN, vR; uniform vec4 uCars[${CARS}], uCarK[${CARS}], uGlowAt, uDisc; uniform vec3 uGlow, uUnder;
/* chips of stone, one in each cell: xy slope, z lighter or darker than the tar; w pixels of the picture are wide: gone before they flicker */
vec4 chips(vec2 p, float w) { vec2 i = floor(p), f = fract(p) - .5; float h = h21(i), g = h21(i + 17.3), r = .24 + .22 * h; f -= (vec2(g, h21(i + 41.9)) - .5) * (.96 - 2. * r); f *= vec2(1. + .5 * g, 1.3 - .4 * g); float d = length(f) / r, on = smoothstep(1.05, .75, d) * smoothstep(.75, .22, w); return vec4(f / r * on, (g * 1.5 - .45) * on - .16 * smoothstep(.75, .22, w), on); }
void main() {
  float s = vR.x, l = vR.y, hw = vR.z, e = abs(l); vec3 V = uCam - vP; float D = length(V); V /= D; vec3 G = normalize(vN + 1e-5); vec2 q = vec2(l, s + uWrap.x);
  vec4 n0 = texture(uNoise, mat2(.88, .47, -.47, .88) * q * .71), n1 = texture(uNoise, q.yx / 3.7 + .21), n2 = texture(uNoise, q / vec2(6.1, 17.) + .37), n3 = texture(uNoise, q / vec2(23., 71.) + .13);
  float near = exp(-D * .05), px = fwidth(l), lane = hw / 3., u = l / lane, rut = exp(-pow((abs(fract(u) - .5) - .26) * 6., 2.));
  // sand: a ragged hem on both sides, a thin veil where no wheel goes, snakes of it that the wind drives across, and the drifts
  float wind = q.y * .22 + q.x * .9 + uTime * 5.2, sn = texture(uNoise, vec2(wind / 31., (q.y - q.x * .35) / 6.5)).r * .62 + texture(uNoise, vec2(wind / 9., (q.y - q.x * .35) / 2.1 + .4)).r * .38, snake = smoothstep(.54, .70, sn) * uDust;
  float hem = smoothstep(hw - 2.9, hw - .1, e + (n2.r - .5) * 3.6 + (n1.r - .5) * 1.3), veil = smoothstep(.46, .72, n3.r * .62 + n2.r * .36) * .42 * (1. - .7 * rut), drift = 0.;
  ${pools.map(([ps, pl, len, w]) => `{ vec2 a = vec2((s - ${glf(ps)}) / ${glf(len / 2)}, (l - ${glf(pl)} - (s - ${glf(ps)}) * .05) / ${glf(w / 2)}); if (abs(a.x) < 1.5) drift = max(drift, smoothstep(1.16, .74, length(a) + (n2.r - .5) * .55 + (n1.r - .5) * .22)); }`).join('\n  ')}
  // close by one sees that it lies between the stones: the edge breaks up into grains
  float raw = max(max(hem, veil), max(drift, snake * .60)), close = smoothstep(26., 5., D) * step(.5, uFine); vec4 nn = close > 0. ? texture(uNoise, q * 3.1) : vec4(.5); vec3 a = texture(uSand, q / 5.2).rgb, b = texture(uSand, q.yx / 2.3 + .4).rgb;
  float grain = (n0.r - .5) * .34 + (b.b - .55) * .55 * near + (nn.g - .55) * .42 * close, sand = smoothstep(.30 - .10 * (1. - close), .62 + .16 * (1. - close), raw + grain);
  // paint, nearly worn away
  float mk = 0., dash = step(fract(s / 12.), .36), a1 = abs(fract(u + .5) - .5) * lane; if (e < hw - lane * .5) mk = smoothstep(.075 + px, .075 - px * .5, a1) * dash; mk = max(mk, smoothstep(.08 + px, .08 - px * .5, abs(e - (hw - .62))));
  float st = s - ${glf(start + 50)}; if (abs(st) < .35 && e < hw) mk = 1.; float gs = fract((s - ${glf(start)}) / 8.); if (s > ${glf(start - 4)} && s < ${glf(start + 48)}) { float g = abs(e - 3.2); mk = max(mk, step(g, 1.35) * step(abs(gs - .72), .012) + step(abs(g - 1.35), .06) * step(.60, gs) * step(gs, .73)); }
  float fin = s - ${glf(finish)}; if (fin > 0. && fin < 5.4) mk = step(.5, fract((floor(l / .9) + floor(fin / .9)) * .5)); mk *= smoothstep(.12, .50, n1.g + n2.r * .55) * (.8 + .2 * n0.r) * (1. - sand);
  // the asphalt itself: stones, seams of tar, patches
  float crack = smoothstep(.022, .0, abs(texture(uNoise, q / vec2(9., 13.)).r - .5)) * smoothstep(.45, .6, n3.g + .15), patch_ = step(.84, h21(floor(q / vec2(3.3, 14.)))) * exp(-D * .015);
  vec3 alb = mix(vec3(.050, .042, .040), vec3(.082, .068, .062), n2.r) * (.72 + .55 * n0.r) * (1. - .35 * patch_) * (1. - .22 * rut); alb = mix(alb, vec3(.012), crack * .8 * exp(-D * .02)); alb = mix(alb, vec3(.42, .39, .34), mk * .85);
  ${ramp ? `if (s > ${glf(ramp[0])} && s < ${glf(ramp[1])}) { float b = fract(s / .46), j = smoothstep(.0, .06, b) * smoothstep(1., .94, b); vec4 w = texture(uNoise, vec2(l / 1.1, floor(s / .46) * .37)); alb = vec3(.17, .090, .050) * (.5 + .9 * w.r) * mix(.35, 1., mix(.8, j, exp(-D * .03))); float ch = abs(fract((s - e * .8) / 7.) - .5); alb = mix(alb, vec3(.62, .30, .045) * (.6 + .5 * w.r), step(ch, .17) * step(e, 2.6)); sand *= .35; }` : ''}${extra}
  float sh = mix(a.b, b.b, .45 * near); vec3 sc = mix(vec3(.44, .195, .088), vec3(.60, .315, .165), smoothstep(.3, .7, n2.r)) * (.45 + .95 * sh); alb = mix(alb, sc, sand);
  vec2 k = ((a.rg - .5) * 1.1 + (b.rg - .5) * near) * smoothstep(.35, .95, sand) * smoothstep(60., 8., D) * .75 + (n0.ba - .5) * .30 * exp(-D * .08) * (1. - sand); if (close > 0.) { vec4 st = chips(mat2(.866, .5, -.5, .866) * q * 39., px * 39.), s2 = chips(mat2(.454, .891, -.891, .454) * q * 63., px * 63.); float bare = close * (1. - sand) * (1. - mk * .6); alb *= 1. + (st.z * .46 + s2.z * .40 + (n1.g - .5) * .35) * bare; k += (st.xy * .22 + s2.xy * .15) * bare; } /* the stones in it, never the same twice */ vec3 N = normalize(G - vec3(k.x, 0., k.y));
  // light: lamps, headlights with a hot spot on both sides, tail lights, the train, the sun with long shadows
  vec3 lamp = groundAt(s, l), red = vec3(0.), head = vec3(0.); float shade = 1., dark = 1.;
  for (int i = 0; i < ${CARS}; i++) {
    vec4 c = uCars[i], w = uCarK[i]; vec2 r = vP.xz - c.xy; float rr = dot(r, r); if (rr > 24000.) continue; vec2 p = vec2(dot(r, vec2(c.w, c.z)), dot(r, vec2(c.z, -c.w))), bx = abs(p) - vec2(.86, 2.05); float d = length(max(bx, 0.)) + min(max(bx.x, bx.y), 0.), f = 1. - w.x;
    shade *= 1. - f * .92 * smoothstep(.62, -.35, d); dark *= 1. - f * .55 * smoothstep(.25, -.35, d); if (uFire.z > .02) { float al = -dot(r, uSunXZ), ac = dot(r, vec2(uSunXZ.y, -uSunXZ.x)); shade *= 1. - f * .60 * uDawn * smoothstep(1.5 + al * .05, .5, abs(ac)) * smoothstep(-.5, 1.2, al) * exp(-max(al, 0.) * .13); }
    float back = -p.y - 2.1, fr = p.y - 2.1; if (rr < 900.) red += vec3(1., .040, .02) * w.y * smoothstep(-.4, 1.2, back) / (1. + back * back * .26 + p.x * p.x * .8);
    if (fr > 0.) { float x = abs(p.x), wd = 1.1 + fr * .17, hot = exp(-pow((x - .62) / (.55 + fr * .055), 2.)); head += vec3(1.25, .98, .70) * w.z * smoothstep(.1, 3.5, fr) * (hot * .75 + exp(-x * x / (wd * wd)) * .85 + .16 * exp(-x * x / (wd * wd * 9.))) * (exp(-fr * .030) + .12 * exp(-fr * .011)) * 1.7; }
    vec2 j = r + vec2(c.z, -c.w) * 3.2; if (rr < 900.) head += vec3(.95, .55, .50) * w.w * exp(-dot(j, j) * .28) * 1.1;
  }
  vec3 underCar = vec3(0.); { vec4 c = uCars[0]; vec2 r = vP.xz - c.xy, p = vec2(dot(r, vec2(c.w, c.z)), dot(r, vec2(c.z, -c.w))), b0 = abs(p) - vec2(.75, 1.9); float d = length(max(b0, 0.)) + min(max(b0.x, b0.y), 0.); underCar = uUnder * exp(-max(d, 0.) * 1.5) * (1. - uCarK[0].x); head += uUnder * exp(-max(d, 0.) * 2.1) * (1. - uCarK[0].x); }
  vec3 blast = uGlow * exp(-dot(vP - uGlowAt.xyz, vP - uGlowAt.xyz) * uGlowAt.w), tr = trainLight(vec3(l, 0., s)); float grit = .75 + .5 * dot(k, vec2(0., 1.)) * 2.;
  float fire = fireAt(vP), sun = sat(dot(N, uSun)) * 1.25; vec3 L = night(N, .95) * (1. - uTun) + lamp + tr + uFireCol * sun * fire;
  vec3 R = reflect(-V, N), sky = skyBase(vec3(R.x, abs(R.y) + .02, R.z)) * (1. - uTun); float F = .03 + .55 * pow(1. - sat(dot(G, V)), 5.);
  vec3 col = alb * (L * shade + (red + head + blast) * grit) + sky * F * (.55 - .40 * sand) * dark + (lamp * .10 + tr * .22 + red * .16 + head * .012) * F * (1. - .8 * sand);
  col += uFireCol * fire * pow(sat(dot(R, uSun)), mix(26., 9., sand)) * F * .55 * shade;                                        // the road of the sun
  // glass studs along the lanes: dark until a headlight finds them
  float sd = smoothstep(.10 + px * .6, .05, min(abs(e - (hw - .30)), 9.)) * step(fract(s / 6.), .022 + D * .00055); col += (l > 0. ? vec3(1.4, .40, .05) : vec3(1.2, 1.15, 1.05)) * sd * (dot(head, vec3(.33)) + dot(lamps(vP, V), vec3(.33)) + .03) * 3.6 * (1. - .75 * uDawn) * (1. - .6 * sand);
  if (uDisc.w > .001) {                                                                                 // the turntable of the car picker: a ring of light and a turning dial
    vec2 r = vP.xz - uDisc.xy; float d = length(r), a2 = atan(r.y, r.x) + uDisc.z, w = max(fwidth(d), .012), rim = smoothstep(w * 1.5 + .022, w * .5, abs(d - 3.45)), tick = smoothstep(.10 + w, .10 - w, abs(d - 3.72)) * step(.62, fract(a2 * 72. / 6.2831853)) * step(fract(a2 * 6. / 6.2831853), .82); vec3 la = vec3(1.0, .50, .20);
    col = mix(col, col * (.55 + .45 * smoothstep(3.3, 3.6, d)), uDisc.w); col += (la * rim * 7. + vec3(.75, .85, 1.) * tick * .8 + la * exp(-abs(d - 3.45) * 3.2) * .16) * uDisc.w; col += underCar * uDisc.w * .95;          // on the table the coloured light also shows on dry ground
   
  }
  OUT(haze(col, vec3(0.), vP))
}`;

/* ------------------------------------------------------------------ the plain far out, and the bottom of the gorge with its river. gorge(p) > 0 inside the gorge */
/** g: numbers of the gorge (see land.js). */
export const gorgeGLSL = (g) => /* glsl */`
float gorge(vec2 p) {
  vec2 r = p - vec2(${glf(g.x)}, ${glf(g.z)}); float a = dot(r, vec2(${glf(g.sin)}, ${glf(-g.cos)})), b = dot(r, vec2(${glf(g.cos)}, ${glf(g.sin)}));
  float m = ${glf(g.a0)} + 15. * sin(b * .0105 + 1.) + 58. * sin(b * .0043 + 2.2), n = ${glf(g.a1)} + 13. * sin(b * .0118 + 4.) + 52. * sin(b * .0047 + .6), t = clamp((b - ${glf(g.head - g.round)}) / ${glf(g.round)}, 0., 1.), w = (n - m) * .5 * (1. - sqrt(1. - t * t));
  return min(min(a - m - w, n - w - a), ${glf(g.head)} - b);
}`;
export const plainFS = (g) => DESERT + OUT + gorgeGLSL(g) + /* glsl */`
in vec3 vP;
void main() {
  vec2 w = vP.xz + uWrap.yz; if (gorge(w) > -22.) discard; vec3 V = uCam - vP; float D = length(V); vec4 a = texture(uNoise, w / 640.), b = texture(uNoise, w / 95. + .3), c = texture(uNoise, w / 17.); vec3 sa = texture(uSand, w / 11.).rgb;
  vec3 alb = mix(vec3(.36, .150, .070), vec3(.56, .280, .140), smoothstep(.3, .7, a.r * .6 + b.r * .4)) * (.55 + .5 * c.r + .3 * sa.b); alb = mix(alb, vec3(.085, .075, .040), smoothstep(.62, .74, c.g) * smoothstep(.45, .65, b.r) * .75);          // low scrub
  vec3 N = normalize(vec3((b.b - .5) * .5 + (sa.r - .5) * .5, 1., (b.a - .5) * .5 + (sa.g - .5) * .5)); vec3 L = night(N, .95) + lamps(vP, N) + uFireCol * (sat(dot(N, uSun)) * 1.2 + .02) * fireAt(vP); OUT(haze(alb * L, vec3(0.), vP))
}`;
export const floorFS = (g) => DESERT + OUT + gorgeGLSL(g) + /* glsl */`
in vec3 vP;
void main() {
  vec2 w = vP.xz, r = w - vec2(${glf(g.x)}, ${glf(g.z)}); float a = dot(r, vec2(${glf(g.sin)}, ${glf(-g.cos)})), b = dot(r, vec2(${glf(g.cos)}, ${glf(g.sin)})), mid = ${glf((g.a0 + g.a1) / 2 - 40)} + 95. * sin(b * .0061 + .4) + 38. * sin(b * .0147), wd = 26. + 9. * sin(b * .009 + 2.), e = abs(a - mid) - wd; vec3 V = uCam - vP; float D = length(V); V /= D;
  vec4 n = texture(uNoise, w / 71.), n2 = texture(uNoise, w / 13.); vec3 alb = mix(vec3(.30, .125, .060), vec3(.52, .27, .145), n.r) * (.6 + .6 * n2.r); alb = mix(alb, vec3(.10, .095, .040), smoothstep(.45, .62, n2.g * .4 + n.r * .6) * smoothstep(60., 12., e) * .8); vec3 N = normalize(vec3((n.b - .5) * .8, 1., (n.a - .5) * .8)), L = night(N, .9) + uFireCol * sat(dot(N, uSun)) * fireAt(vP), col = alb * L;
  float in_ = smoothstep(1.5, -1.5, e + (n2.r - .5) * 5.); if (in_ > .01) { vec4 k = texture(uNoise, vec2(b - uTime * 3., a) / vec2(41., 17.)), k2 = texture(uNoise, vec2(b - uTime * 4.5, a) / vec2(11., 6.)); vec3 M = normalize(vec3((k.b - .5) * .35 + (k2.b - .5) * .3, 1., (k.a - .5) * .35 + (k2.a - .5) * .3)), R = reflect(-V, M); R.y = abs(R.y) + .02; R = normalize(R); float F = .05 + .95 * pow(1. - sat(dot(M, V)), 4.); vec3 wa = vec3(.010, .045, .055) * (uAmb * 3. + .02) + skyBase(R) * F * 1.4 + uStars * .10 * step(.93, h21(floor(vP.xz * .5))) * step(.6, k2.r) + vec3(.4, .5, .6) * smoothstep(.60, .72, k2.r * .6 + k.r * .4) * uAmb * 2.; col = mix(col, wa, in_); }
  OUT(deep(haze(col, vec3(0.), vP), vP))
}`;

/* ------------------------------------------------------------------ what people built. Material numbers: things.py. iC colour and seed, iD as for rock (w: 1 = hangs and sways) */
export const THING_VS = /* glsl */`
in float aMat, aAO; in vec2 aKey; in vec4 iA, iB, iC, iD; uniform float uRoll; out vec3 vP, vN, vC, vL, vR, vG; out vec2 vK; out float vM, vA; flat out float vS;
void main() {
  vec3 p = position, n = normal; if (aMat > 16.5 && aMat < 17.5) { float r = aKey.x * 2., z = aKey.y * 20., a = uRoll / max(r, .2), c = cos(a), s = sin(a); vec2 q = vec2(p.y - r, p.z - z); p.y = r + c * q.x - s * q.y; p.z = z + s * q.x + c * q.y; n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z); }      // wheels: centre given by the keys
  if (aMat > 20.5 && aMat < 21.5) { float a = uTime * 1.3, c = cos(a), s = sin(a); vec2 q = p.xy - vec2(0., 11.); p.xy = vec2(c * q.x - s * q.y, 11. + s * q.x + c * q.y); n.xy = mat2(c, s, -s, c) * n.xy; }                                      // blades of the windmill
  p *= iB.xyz; n = normalize(n / iB.xyz + 1e-5); vL = p; vG = n; if (iD.w > .5 && iD.w < 1.5) { float a = sin(uTime * 1.1 + iC.a * 40.) * .06; p.x += a * p.y; }
  float c = cos(iA.w), s = sin(iA.w); vP = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; vN = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z); vK = aKey; vM = aMat; vA = aAO; vC = iC.rgb; vS = iC.a; vR = vec3(iD.y + p.x * iD.z, vP.y - iB.w, iD.x - p.z * iD.z); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
}`;
export const THING_FS = DESERT + OUT + /* glsl */`
in vec3 vP, vN, vC, vL, vR, vG; in vec2 vK; in float vM, vA; flat in float vS; uniform float uSignal, uGlowK;
float disc(vec2 p, float r, float w) { return smoothstep(r + w, r - w, length(p)); }
void main() {
  int m = int(vM + .5); vec3 V = uCam - vP; float D = length(V); V /= D; vec3 G = normalize(vN + 1e-5), N = G, alb = vec3(.2), g = vec3(0.), spec = vec3(0.); float ao = vA, gloss = .25, metal = 0.; vec2 tq = abs(vG.y) > .7 ? vL.xz : abs(vG.x) > abs(vG.z) ? vL.zy : vL.xy; vec4 n = texture(uNoise, tq / 2.9 + vS), n2 = texture(uNoise, tq / 17. + vS);
  float fl = .86 + .14 * sin(uTime * 7. + vS * 50.) * sin(uTime * 11.3 + vS * 31.);
  if (m == 0) { vec3 b = texture(uCliff, tq / 5.).rgb; vec2 c = vec2(tq.x / 1.5 + .5 * mod(floor(tq.y / .62), 2.), tq.y / .62), f = abs(fract(c) - .5); float j = smoothstep(.5, .46, f.x) * smoothstep(.5, .41, f.y); alb = mix(vec3(.36, .225, .155), vec3(.55, .375, .260), h21(floor(c))) * (.45 + .85 * b.b) * mix(.5, 1., mix(.88, j, exp(-D * .012))); alb *= mix(vec3(1.), vec3(.55, .42, .40), smoothstep(.5, .7, n2.r) * .6); }                       // pale stone blocks
  else if (m == 1) { alb = mix(vec3(.040, .038, .042), vec3(.13, .050, .024), smoothstep(.42, .66, n.r)); gloss = 1.; metal = .4; }                            // dark iron, rusty
  else if (m == 2) { float w = texture(uNoise, vec2(tq.x * .35 + vS, tq.y * 2.3)).r * .6 + .4 * texture(uNoise, vec2(tq.x * 2.3, tq.y * .35)).r; alb = mix(vec3(.115, .060, .034), vec3(.235, .145, .092), w) * (.7 + .5 * n2.r); gloss = .12; }          // old wood
  else if (m == 3) { alb = mix(vC, vec3(.17, .060, .026), smoothstep(.50, .70, n.r * .6 + n2.r * .4 + (1. - ao) * .2)); gloss = .8; }                          // painted steel in the colour of the thing, rust in the corners
  else if (m == 4) { alb = vec3(.44, .24, .075) * (.6 + .6 * n.r); gloss = 2.6; metal = 1.; }                                                                     // brass
  else if (m == 5) { alb = mix(vec3(.010, .062, .066), vec3(.018, .098, .096), n2.r) * (.75 + .5 * n.r); alb = mix(alb, vec3(.10, .055, .035), smoothstep(.62, .78, n.r * .5 + n2.r * .5)); gloss = 1.6; metal = .35; }                       // the teal armour of the train
  else if (m == 6) { float k = .40 + .50 * texture(uNoise, vec2(tq.x * .5, tq.y * .8 - uTime * .9) + vS).r; g = mix(vec3(2.6, .42, .04), vec3(6.5, 2.4, .5), k * k) * uGlowK * (.7 + .3 * fl); alb = vec3(0.); }                       // fire behind the slats
  else if (m == 7) { g = vec3(7.5, 3.4, 1.05) * fl * (1. - .55 * uDawn); alb = vec3(.2); }                                                                      // warm lamp glass
  else if (m == 8) { g = vec3(7., .22, .08) * (.25 + .75 * smoothstep(.0, .25, sin(uTime * 3.6 + vS * 6.28)))  * (1. - .5 * uDawn); alb = vec3(.1, .01, .01); }          // red lamp, breathing
  else if (m == 9) { g = vec3(8.5, 7.8, 6.6); alb = vec3(.2); }                                                                                                  // white lamp
  else if (m == 10) { alb = vec3(.35, .30, .26); g = vC * (dot(lamps(vP, V), vec3(.4)) * 11. + .03) * (1. - .6 * uDawn); }                                       // reflector: only the headlights wake it
  else if (m == 11) { float r = abs(fract(atan(vL.x - vK.x * 4., vL.z - vK.y * 4.) * 2.228) - .5); alb = mix(vec3(.030, .062, .030), vec3(.085, .130, .060), r * 1.6) * (.7 + .6 * n.r); gloss = .5; alb += vec3(.14, .13, .09) * smoothstep(.42, .5, r) * exp(-D * .03); }          // cactus: ribs with pale thorns
  else if (m == 12) { alb = mix(vec3(.26, .17, .075), vec3(.44, .32, .16), vK.x * .5 + .5) * (.6 + .6 * n.r); gloss = 0.; }                                      // dry grass, bushes
  else if (m == 13) { float on = step(.25, fract(vS * 7.3 + floor(vL.y / 3.) * .37 + floor(vL.z / 2.6) * .61)); vec2 q = vK * .5 + .5; g = vec3(3.4, 1.45, .42) * (.35 + .75 * q.y) * on * fl * (1. - .6 * uDawn); alb = vec3(.02); }                       // lit window
  else if (m == 14) { alb = vec3(.012); gloss = .3; }                                                                                                              // black
  else if (m == 15) { float c = step(.5, fract((vL.y + (vK.x > 0. ? 1. : -1.) * tq.x) / 1.1)); alb = mix(vec3(.05, .042, .040), vec3(.66, .30, .035), c) * (.75 + .4 * n.r); g = vec3(1.3, .55, .06) * c * dot(lamps(vP, V), vec3(.33)) * .9; }              // warning stripes that throw light back
  else if (m == 16) { float k = floor(vK.x * 4. + .5); g = uSignal > 3.5 ? vec3(.25, 5.2, 1.6) : vec3(6.5, .22, .08) * step(k, uSignal - .5); alb = vec3(.02); }                                                                                    // start lamps: 0 dark, 1..3 red, 4 green
  else if (m == 17) { alb = mix(vec3(.05, .052, .058), vec3(.12, .06, .035), smoothstep(.5, .7, n.r)); gloss = 1.4; metal = .5; }                               // wheels
  else if (m == 18) {                                                                                                                                             // the big sign: a sun that rises over two table mountains, drawn in small lamps
    vec2 q = vK * vec2(1., .8), c = (floor(q * 15.) + .5) / 15.; float b = disc((q - c) * 15., .36, .12), r = length(c - vec2(0., -.12)), sun = step(r, .34) * step(-.12, c.y), ray = step(.42, r) * step(r, .72) * step(.62, cos(atan(c.x, c.y + .12) * 9.)) * step(-.05, c.y), mesa = step(-.52, c.y) * step(c.y, -.18 + .30 * step(.44, abs(c.x)) * step(abs(c.x), .86));
    vec3 l = vec3(6.5, 2.7, .5) * sun + vec3(5.2, 1.5, .25) * ray * (.55 + .45 * sin(uTime * 2.2 - r * 9.)) + vec3(4.6, .55, .22) * mesa * (1. - sun); g = l * b * (1. - .5 * uDawn); alb = vec3(.055, .075, .085) + .02 * n.r; }
  else if (m == 19) { float s = step(.5, fract(vK.x * 6.)); alb = mix(vec3(.50, .36, .22), vec3(.34, .070, .035), s) * (.7 + .4 * n.r); gloss = 0.; g = alb * vec3(1.2, .6, .25) * vC * (1. - G.y) * .4; }                                                    // striped awning, lit from below
  else if (m == 22) { float px = fwidth(vL.z), sl = smoothstep(.10, .20, abs(fract(vL.z / .31) - .5)); g = mix(vec3(3.2, .75, .10), vec3(6.5, 2.4, .5), sl) * mix(sl, .55, smoothstep(.10, .30, px)) * uGlowK * fl; alb = vec3(0.); }
  else if (m == 23) { float k = vK.x * (.55 + .45 * texture(uNoise, vec2(vL.y * .5 - uTime * .7, vL.z * .4) + vS).r); g = mix(vec3(2.2, .34, .03), vec3(6.2, 2.2, .45), k) * k * uGlowK * fl; alb = vec3(.012, .066, .068); gloss = 1.; }
  else if (m == 24) { alb = mix(vec3(.018, .105, .108), vec3(.030, .150, .142), n2.r) * (.75 + .5 * n.r); alb = mix(alb, vec3(.13, .065, .038), smoothstep(.60, .76, n.r * .5 + n2.r * .5)); gloss = .22; }                       // teal paint that has gone dull: the flat wagons (r2b), which one sees at a flat angle
  else if (m == 21) { alb = vec3(.34, .33, .31) * (.6 + .6 * n.r); gloss = .8; }
  else if (m == 20) { g = vec3(1.7, .66, .15) * fl * (.4 + .6 * sat(dot(N, V))) * (1. - .55 * uDawn); alb = vec3(.4, .3, .2); }                                   // frosted glass of a lantern
  bool train = vR.x > 900.; float up = N.y * .5 + .5, fire = fireAt(vP); vec3 hd = lamps(vP, N) * (train ? .16 : 1.), tr = train ? vec3(.62, .20, .035) * (1. - up) * (1. - smoothstep(1., 3.4, vL.y)) * uGlowK : trainLight(vR), st = groundAt(vR.z, clamp(vR.x, -16., 16.)) * exp(-max(vR.y, 0.) / 8.) * exp(-max(abs(vR.x) - 16., 0.) * .09), L = night(N, up) * ao * (1. - uTun) + hd * mix(ao, 1., .5) + tr * mix(ao, 1., .4) + st * (.8 - .3 * N.y) * ao + uFireCol * sat(dot(N, uSun)) * fire * mix(ao, 1., .5);
  if (gloss > .02) { vec3 R = reflect(-V, N); float F = mix(.04, .5, metal) + (1. - mix(.04, .5, metal)) * pow(1. - sat(dot(N, V)), 5.); vec3 e = skyBase(vec3(R.x, abs(R.y), R.z)) * (1. - uTun) * 1.3 + st * .8 + tr * .6 + uFireCol * fire * pow(sat(dot(R, uSun)), 28.) * 2.5; g += mix(vec3(1.), alb * 2.2, metal) * (e * F * gloss + hd * F * gloss * .35) * ao; }
  OUT(deep(haze(alb * L * (1. - .5 * metal), g, vP), vP))
}`;

/* ------------------------------------------------------------------ the sky: a night far from any town, then the slow fire of the dawn */
export const SKY_FS = /* glsl */`
in vec3 vD; out vec4 o; uniform sampler2D uMilky; uniform mat3 uGal; uniform vec4 uDawnK; uniform vec3 uDisc3;
void main() {
  vec3 d = normalize(vD); d.y = max(d.y, 0.); vec3 c = skyBase(d); float e = d.y, az = atan(d.x, -d.z);
  if (uStars > .005) {                                                                                  // the band of the Milky Way with its dark clouds, and the dust of stars nobody can count
    vec3 q = uGal * d; float la = asin(clamp(q.y, -1., 1.)) * .954929659, lo = atan(q.x, q.z) * .15915494; if (abs(la) < .5) {
      vec3 m = textureLod(uMilky, vec2(lo + .5, .5 - la), 0.).rgb; float gl = m.r * m.r * 1.9; vec2 gq = vec2(lo * 3400., la * 566.), cell = floor(gq), gf = fract(gq) - .5 - (vec2(h21(cell + 3.), h21(cell + 5.)) - .5) * .5; float dh = h21(cell + 9.), dust = step(.86, h21(cell)) * smoothstep(.36, .0, length(gf)) * dh * dh * 3.4; vec3 tone = mix(vec3(.46, .58, 1.05), vec3(1.05, .74, .52), m.b); tone = mix(tone, vec3(.95, .34, .55), smoothstep(.62, .80, texture(uNoise, vec2(lo * 6., la * 2.)).r) * .55);
      c = c * (1. - .60 * m.g * uStars * uDawnK.w) + tone * gl * (.46 + 1.5 * dust) * (1. - .62 * m.g) * uStars * uDawnK.w * smoothstep(.0, .16, e); }
    c += vec3(.020, .055, .045) * uStars * exp(-pow((e - .10) / .085, 2.)) * (.8 + .5 * texture(uNoise, vec2(az * .7, e * 2.)).r); }                                  // airglow
  c += vec3(.62, .22, .34) * uDawnK.x * exp(-pow((e - .13) / .075, 2.)) * (.5 - .5 * dot(normalize(d.xz + 1e-5), uSunXZ)) - uDawnK.x * vec3(.10, .07, .02) * exp(-pow(e / .055, 2.)) * (.5 - .5 * dot(normalize(d.xz + 1e-5), uSunXZ));       // the rose belt opposite the sun, above the shadow of the earth
  float m = dot(d, uSun); if (uDawnK.y > .003) { vec4 k = cloudAt(d); vec3 lit = uCloudLit * k.r * k.r * 2. + uCloudAmb * (.12 + pow(k.g, 1.5) * 1.1) + skyBase(d) * .15; c = mix(c, lit, k.b * smoothstep(.0, .05, e) * uDawnK.y); }
  c += uDisc3 * smoothstep(.99868, .99892, m) * (.70 + .30 * smoothstep(.99868, .9999, m));                                                                          // the sun, big and soft
  // table mountains beyond the last real one: three flat layers, each paler
  if (e < .085) for (int i = 0; i < 3; i++) { float f = float(i), s = az * (2.3 - f * .4) + f * 3.7, a = texture(uNoise, vec2(s * .11, .13 + f * .31)).r, b = texture(uNoise, vec2(s * .43, .57 + f * .17)).r, g = texture(uNoise, vec2(s * .97, .31 + f * .23)).r, h = .001 + (2. - f) * .005 + (smoothstep(.44, .60, a + (b - .5) * .20) * .010 + smoothstep(.535, .560, a + (b - .5) * .12) * .017 + smoothstep(.60, .635, b * .6 + g * .4) * .010) * (1.15 - f * .15) + (g - .5) * .003, w = fwidth(e) + .0004, k = smoothstep(w, -w, e - h);
    vec3 far = hazeCol(vec3(d.x, 0., d.z), uCam + d * 4000.); c = mix(c, mix(far * vec3(.62, .52, .62), far, .30 + f * .25 + (.70 - f * .25) * exp(-e * 95.)) + uFarFire * (1. - f * .25) * smoothstep(h - .012, h, e) * sat(.35 - .8 * m), k * .95); }
  float f = exp(-e * mix(15., 9., uHaze.z)) * mix(.55, .35, uHaze.z) * uDawnK.z; c = mix(c, hazeCol(vec3(d.x, 0., d.z), uCam + d * 900.), f); o = vec4(sane(c), 1.);
}`.replace('uniform vec3 uDisc3;', 'uniform vec3 uDisc3, uFarFire;');
/* single stars: points on the dome, sharp at any size */
export const STAR_VS = /* glsl */`in vec4 aStar; uniform float uPx; out vec4 vC; void main() { vec4 c = projectionMatrix * vec4(mat3(viewMatrix) * position * 100., 1.); gl_Position = c.xyww; gl_Position.z = c.w * .99998; float tw = 1. - .35 * smoothstep(.55, .05, position.y) * (.5 + .5 * sin(uTime * (2. + 5. * fract(aStar.x * 7.)) + aStar.x * 90.)); gl_PointSize = max(aStar.x * uPx, 1.5); vC = vec4(aStar.yzw * tw * uStars * smoothstep(.015, .16, position.y), step(2.6, aStar.x)); vH = 1.; }`;
export const STAR_FS = /* glsl */`in vec4 vC; out vec4 o; void main() { vec2 q = gl_PointCoord * 2. - 1.; float r = length(q), k = smoothstep(1., .0, r); k = mix(k * k, k * k * k * 1.2 + .30 * (exp(-abs(q.x) * 26.) + exp(-abs(q.y) * 26.)) * (1. - r), vC.a); o = vec4(vC.rgb * max(k, 0.), 0.); }`;
/* glows that move: lamps of the cars and of the train in the dusty air. iA place and size, iB colour */
export const GLOW_VS = /* glsl */`in vec4 iA, iB; out vec2 vQ; out vec3 vC; void main() { vec4 v = viewMatrix * vec4(iA.xyz, 1.); float D = length(v.xyz); vQ = position.xy; vC = iB.rgb * smoothstep(1., 7., D) * exp(-D * iB.a); v.xy += position.xy * iA.w; v.xyz *= 1. - .8 / max(D, 1.); gl_Position = projectionMatrix * v; vH = 1.; }`;
export const GLOW_FS = 'in vec2 vQ; in vec3 vC; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; float k = 1. - r; o = vec4(vC * k * k * (.25 + .75 * k * k * k), 0.); }';
/* the light of the headlights in dusty air: soft cones. iA place and length, iB direction and width at the end, iC strength */
export const BEAM_VS = /* glsl */`in vec4 iA, iB; in float iC; out vec3 vN, vP; out vec2 vL; void main() { vec3 d = normalize(iB.xyz), sx = normalize(cross(d, vec3(.01, 1., .02))), sz = cross(sx, d), p = position; vL = vec2(-p.y, iC); vec3 w = iA.xyz + d * (-p.y) * iA.w + (sx * p.x + sz * p.z) * iB.w; vN = normalize(sx * normal.x + sz * normal.z); vP = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); vH = 1.; }`;
export const BEAM_FS = /* glsl */`in vec3 vN, vP; in vec2 vL; out vec4 o; void main() { vec3 V = uCam - vP; float D = length(V), k = abs(dot(normalize(vN), V / D)), n = texture(uNoise, vP.xz / 13. + vec2(uTime * .35, 0.)).r * .6 + texture(uNoise, vec2(vP.x + vP.z, vP.y * 2.) / 5. - uTime * .2).r * .4; o = vec4(vec3(1.30, 1.0, .70) * k * k * smoothstep(0., .05, vL.x) * pow(max(1. - vL.x, 0.), 1.7) * (.25 + 1.5 * smoothstep(.3, .75, n)) * smoothstep(.8, 5., D) * vL.y, 0.); }`;
/* billows of dust and steam. iA place and size, iB light colour and cover, iC turn, height of the ground, two numbers */
export const PUFF_VS = /* glsl */`in vec4 iA, iB, iC; out vec2 vQ, vS; out vec4 vC; out vec3 vP; out float vY; void main() { vec4 v = viewMatrix * vec4(iA.xyz, 1.); float D = -v.z, c = cos(iC.x), s = sin(iC.x); vec2 q = position.xy * iA.w; v.xy += q; vQ = mat2(c, -s, s, c) * position.xy; vec3 w = iA.xyz + vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * q.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * q.y; vP = w; vY = (w.y - iC.y) / max(iA.w * .45, .1); vS = iC.zw; vC = iB; vC.a *= smoothstep(1.4, 7., D) * smoothstep(iA.w * .5, iA.w * 1.7, D);                    // a billow the camera flies into fades instead of greying the picture
   gl_Position = projectionMatrix * v; vH = 1.; }`;
export const PUFF_FS = /* glsl */`in vec2 vQ, vS; in vec4 vC; in vec3 vP; in float vY; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; vec4 n = texture(uNoise, vQ * .17 + vS), n2 = texture(uNoise, vQ * .43 + vS.yx); float b = n.r * .7 + n2.r * .3, a = smoothstep(1., .25, r + (b - .5) * .9) * smoothstep(.12, .62, b + (1. - r) * .45) * vC.a * smoothstep(0., 1., vY); vec3 c = vC.rgb * (.55 + .9 * b); vec3 V = vP - uCam; float od = optical(vP, length(V)); vec3 X = exp(-od * vec3(.92, 1., 1.12)); c = c * X + hazeCol(normalize(V), vP) * (1. - X); o = vec4(c * a, a); }`;
/* grains that fly past: a box of them travels with the camera */
export const GRAIN_VS = /* glsl */`in vec4 iA; uniform vec3 uRun, uVel, uLit, uAhead; uniform float uK; out vec2 vQ; out vec3 vC; void main() { vec3 box = vec3(26., 8., 26.), p = (fract(iA.xyz - uRun / box) - .5) * box; p += uAhead * 8.; float D = length(p); vec3 a = uCam + p, d = uVel * .010 * (.5 + .8 * iA.w), e = normalize(-p), sd = normalize(cross(d, e)); float w = .0035 + D * .0007; vec3 q = a + d * position.y + sd * position.x * w; vQ = position.xy; float ah = max(dot(normalize(p), uAhead), 0.); vC = uLit * (.35 + iA.w) * (.35 + 1.6 * smoothstep(.75, 1., ah)) * smoothstep(1.6, 4.5, D) * smoothstep(14., 7., D) * step(iA.w, uK); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); vH = 1.; }`;
export const GRAIN_FS = 'in vec2 vQ; in vec3 vC; out vec4 o; void main() { o = vec4(vC * (1. - abs(vQ.x)) * (1. - vQ.y * vQ.y) * .5, 0.); }';
