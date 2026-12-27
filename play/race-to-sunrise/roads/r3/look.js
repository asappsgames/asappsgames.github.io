// GLSL of Cloud pass. It stands behind the chunks AIR and LAY of ../../shaders.js and uses their sky, haze and street light.
// Three lights matter here: the moon (or later the sun) with baked shadows, paper lanterns (they are in the street's own light picture), and the head lamps of the cars, which find rock, trees and mist beside the road.
import { AT, CUT } from './shape.js';
import { glf } from '../../util.js';

export const LAMPS = 3;                                          // head lamps that reach beyond the road: the player and the two nearest rivals
/** Numbers of my own for all shaders of this road. */
export const NIGHT = /* glsl */`
uniform vec4 uHeadP[${LAMPS}], uHeadD[${LAMPS}]; uniform vec3 uMoonL; uniform float uSnowAt;
// lamps of the cars: a wide low beam with a bright middle. N: 0 when the thing has no clear side
vec3 heads(vec3 p, vec3 N, float wrap) {
  vec3 s = vec3(0.); for (int i = 0; i < ${LAMPS}; i++) { float k = uHeadP[i].w; if (k < .01) continue; vec3 r = p - uHeadP[i].xyz; float f = dot(r, uHeadD[i].xyz); if (f < .5 || f > 150.) continue; vec3 a = r - uHeadD[i].xyz * f; float w = 1.6 + f * .30, up = 1.1 + f * .115, e = exp(-(dot(a.xz, a.xz)) / (w * w)) * exp(-(a.y * a.y) / (up * up)), n = sat((dot(N, -r) / (length(r) + .1) + wrap) / (1. + wrap)); s += vec3(1.0, .95, .84) * k * e * n * smoothstep(.5, 5., f) * 34. / (18. + f + f * f * .055); } return s;
}
float snowAt(float s) { return smoothstep(${glf(AT.snow - 40)}, ${glf(AT.snow + 160)}, s) * (1. - smoothstep(${glf(AT.lip - 10)}, ${glf(AT.lip + 60)}, s)); }
`;

/* ------------------------------------------------------------------ the sea of clouds: a fan of triangles around the camera, lifted by a baked tile (sea.webp: r height, g light of the low sun, b open sky) */
export const SEA = { y: 165, tile: 1500, high: 96 };
export const SEA_AT = /* glsl */`
uniform sampler2D uSea; uniform float uSeaUp, uSeaOn; uniform vec4 uAxis;                    // uAxis: a point and the direction of the last straight
vec2 seaUv(vec2 w) { w += uWrap.yz + vec2(uTime * 1.6, uTime * .7); return vec2(dot(w, uSunXZ), dot(w, vec2(-uSunXZ.y, uSunXZ.x))) / ${glf(SEA.tile)}; }
float seaTop(vec2 w, float lod) {                              // it keeps low where the road runs, and swells into hills to both sides
  vec2 q = seaUv(w), r = w + uWrap.yz - uAxis.xy; float off = abs(dot(r, vec2(uAxis.w, -uAxis.z))), k = smoothstep(26., 380., off); return ${glf(SEA.y - 6)} + uSeaUp + 10. * k + ((textureLod(uSea, q, lod).r - .5) * .78 + (textureLod(uSea, q * .29 + .37, 0.).r - .5) * .95) * ${glf(SEA.high)} * (.30 + .70 * k);
}
// the light was baked for a sun that stands low: before it rises only the glow of the horizon reaches the crests. T: towards the eye
vec3 seaColour(vec2 w, vec3 T, float D) {
  vec2 q = seaUv(w); vec4 a = texture(uSea, q), b = texture(uSea, q * .29 + .37), f = texture(uSea, q * 4.3 + .11); float lit = a.g * mix(.55, 1.25, b.g), open_ = a.b * (.55 + .45 * b.b), near = exp(-D * .004); lit *= mix(1., .62 + .76 * f.g, near * .8); open_ *= mix(1., .75 + .4 * f.b, near * .8);
  float sunny = max(dot(-T, vec3(uSunXZ.x, 0., uSunXZ.y)), 0.), fwd = pow(sunny, 6.), rim = pow(1. - sat(T.y * 2.2), 3.), deep = smoothstep(.62, .18, a.r * .6 + b.r * .4); vec3 dusk = uSkySun * .34 + uSkyHor * .30, sh = uAmb * vec3(.62, .66, .98) * .62 + uSkyTop * .20; lit = lit * lit * 1.25;
  return sh * (.20 + .80 * open_) * (1. - .45 * deep) + dusk * lit * (.60 + .9 * fwd) + uSunCol * lit * (.100 + .30 * fwd + .10 * rim) + uSunCol * smoothstep(.62, .95, a.r) * fwd * .14;
}
`;
/* ------------------------------------------------------------------ the mountain. FAR: the peaks around, moved along when the road repeats itself */
export const LAND_VS = /* glsl */`
in vec4 aN, aK; in vec3 aS; uniform vec2 uFar; out vec3 vP, vN; out vec4 vK; out vec3 vS; out float vE;
void main() { vec3 p = position;
#ifdef FAR
  p.xz += uFar;                                                   // they stay where they are while the road repeats itself, and never let the car reach them
#endif
  vP = p; vN = aN.xyz; vE = aN.w; vK = aK; vS = aS; gl_Position = lay(p, aS.z); }`;
export const LAND_FS = NIGHT + SEA_AT + /* glsl */`
uniform vec2 uFar; uniform vec4 uFrame; uniform sampler2D uPeaks;
in vec3 vP, vN, vS; in vec4 vK; in float vE, vH; out vec4 o;
void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN); float ao = vK.x, lit = vK.y, rock = vK.w, fine = exp(-D * .03);
#ifdef FAR
  // the outline comes from the mesh, the light from a picture of the relief, turned from the start of the road into the world
  vec2 q = vP.xz - uFar, e = q - uFrame.xy; e = vec2(e.x * uFrame.z + e.y * uFrame.w, e.y * uFrame.z - e.x * uFrame.w); vec3 rl = texture(uPeaks, (e + vec2(6500.)) / vec2(${glf(556 * 36)}, ${glf(362 * 36)})).rgb; vec2 nn = (rl.xy - .502) * 2.; float ny = sqrt(max(1. - dot(nn, nn), .02)); N = normalize(vec3(nn.x * uFrame.z - nn.y * uFrame.w, ny, nn.x * uFrame.w + nn.y * uFrame.z)); ao = min(ao * 1.15, 1.) * rl.b * 1.15;
  vec4 a = texture(uNoise, q / 900.), b = texture(uNoise, q / 260. + .3); vec4 c = vec4(.5); float steep = 1. - N.y;
  vec3 stone = mix(vec3(.10, .105, .125), vec3(.20, .19, .20), a.r), wood = vec3(.020, .034, .034) * (.6 + b.r); float forest = smoothstep(420., 250., vP.y + (b.r - .5) * 160.) * smoothstep(.62, .40, steep); 
#else
  vec2 q = vP.xz; float steep = 1. - N.y; vec2 w = vec2(q.x + q.y * .7, vP.y * 1.15); vec4 a = texture(uNoise, q / 34.), b = mix(texture(uNoise, q / 6.3), texture(uNoise, w / 7.1), smoothstep(.30, .55, steep)), c = mix(texture(uNoise, q / 1.7), texture(uNoise, w / 2.1), smoothstep(.30, .55, steep));
  N = normalize(N + (vec3(c.b, .5, c.a) - .5) * 1.5 * fine + (vec3(b.b, .5, b.a) - .5) * .9 * exp(-D * .012));
  float band = texture(uNoise, vec2(vP.y / 23. + a.r * .5, .37)).r; vec3 stone = mix(vec3(.075, .080, .098), vec3(.21, .20, .205), smoothstep(.25, .75, b.r * .55 + band * .5)) * (.72 + .5 * c.r); stone = mix(stone, vec3(.050, .070, .040), smoothstep(.60, .78, a.r * .5 + b.g * .3 + N.y * .28) * .8 * (1. - vK.z));                                     // moss on the ledges
  vec3 wood = mix(vec3(.036, .034, .022), vec3(.030, .050, .026), smoothstep(.40, .62, a.r + (b.r - .5) * .4)) * (.55 + .9 * c.r); wood = mix(wood, vec3(.105, .088, .066) * (.6 + .7 * c.r), smoothstep(.35, .9, vE) * .9); float forest = 1.;                                                                                                        // needles and moss, gravel next to the road
#endif
  float white_ = vK.z;
#ifdef FAR
  rock = smoothstep(.20, .42, steep); white_ = smoothstep(210., 420., vP.y + (a.r - .5) * 230. + (b.r - .5) * 90.);
#endif
  vec3 alb = mix(mix(stone, wood, forest * (1. - rock)), stone, rock); float sn = white_ + (b.r - .5) * .55 * (1. - abs(white_ * 2. - 1.)) - smoothstep(.34, .75, steep) * .75; float snow = smoothstep(.36, .60, sn); alb = mix(alb, vec3(.60, .67, .80) * (.90 + .16 * b.r), snow);
  float ndm = dot(N, uMoon.xyz), nds = dot(N, uSun), wrap = snow * .25; vec3 L = (uAmb * (.32 + .68 * (N.y * .5 + .5)) + uMoonL * uMoon.w * .16) * ao * mix(1., 1.25, snow) + uMoonL * uMoon.w * sat((ndm + wrap) / (1. + wrap)) * lit + uSunCol * sat((nds + wrap) / (1. + wrap)) * lit * .9 + uSunCol * pow(1. - sat(dot(N, V)), 4.) * sat(.25 + .75 * dot(-V, uSun)) * (.10 + .22 * snow) * ao;
#ifndef FAR
  vec3 G = groundAt(vS.x, clamp(vS.y, -17.5, 17.5)) * smoothstep(26., 8., abs(vS.y)) * exp(-abs(vP.y - vS.z) * .16) * ao; L += G * (.9 + .3 * N.y); L += heads(vP, N, .25) * (.4 + .6 * ao);
#endif
  vec3 g = vec3(0.); 
#ifndef FAR
  vec2 gq = q * 21.; float gh = h21(floor(gq)), glit = step(.985, gh) * smoothstep(.30, .05, length(fract(gq) - .5 - .4 * (fract(gh * vec2(5170., 9110.)) - .5))) * 1.6 * snow * smoothstep(15., 3., D); g += vec3(.7, .85, 1.1) * glit * dot(L, vec3(.3)) * .9 * pow(sat(sin(dot(V, vec3(40., 31., 23.)) + h21(floor(q * 21.) + 3.) * 40.)), 6.);
#endif
  vec3 col = alb * L; col = haze(col, g, vP);
  if (uSeaOn > .5 && vP.y < ${glf(SEA.y + 90)}) { float top = seaTop(vP.xz, 1.), m = smoothstep(top + 26. + a.r * 14., top - 4., vP.y); col = mix(col, haze(seaColour(vP.xz, V, D), vec3(0.), vP), m * m * (3. - 2. * m)); }                                    // it goes under in the clouds, not into a line
  o = vec4(sane(col), uMir > .5 ? vH : 1.);
}`;

/* ------------------------------------------------------------------ all things: trees, houses, lanterns, gates. One shader, a material number per corner (see make_pass.py) */
export const THING_VS = /* glsl */`
in float aMat, aAO; in vec2 aKey; in vec4 iA, iB, iC, iD; out vec3 vP, vN, vC; out vec2 vKey, vF; out vec4 vR; flat out float vSeed; out float vM, vA, vUp;
void main() {
  vec3 p = position * iB.xyz, n = normalize(normal / iB.xyz + 1e-5); float c = cos(iA.w), s = sin(iA.w), k = iC.a * 40.; int m = int(aMat + .5);
  if (m == 9) { float a = (sin(uTime * 1.1 + k) + .5 * sin(uTime * 2.3 + k * 3.)) * .0016 * p.y * p.y; p.x += a; p.z += a * .6 + sin(uTime * 3.1 + p.y * 2. + k) * .03 * aKey.x; }                        // trees breathe in the wind
  if (m == 20) p.xz += vec2(sin(uTime * 2.1 + k), cos(uTime * 1.7 + k)) * .09 * aKey.x;
  if (iD.w > 2.5) { float a = uTime * .55, q = cos(a), w = sin(a); p.yz = vec2(q * p.y - w * p.z, w * p.y + q * p.z); n.yz = vec2(q * n.y - w * n.z, w * n.y + q * n.z); }                                        // the mill wheel
  if (iD.w < 0.) { float a = sin(uTime * 1.3 + k) * .08, b = sin(uTime * .9 + k * 2.) * .05; p.x -= a * p.y; p.z -= b * p.y; }                                                                            // hangs: swings
  if (m == 16 && iD.w > 1.5 && iD.w < 2.5) { float f = aKey.y * .5 + .5, w = uTime * 5.2 + k; p.x += sin(w - f * 5.5) * .42 * f * iB.x; p.y += (sin(w * .8 - f * 4.) * .26 - .45 * f) * f * iB.x; }                               // a cloth fish swims in the wind
  vec3 w = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; vN = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z); vP = w; vec2 t = normalize(vec2(-n.z, n.x) + 1e-5); vF = vec2(dot(p.xz, t), p.y); vM = aMat; vA = aAO; vKey = aKey; vC = iC.rgb; vSeed = iC.a; vUp = p.y;
  vR = vec4(iD.x - p.z * iD.z, iD.y + p.x * iD.z, p.y + iA.y - iB.w, abs(iD.w)); gl_Position = lay(w, iB.w);
}`;
const ROOM = /* glsl */`
uniform sampler2D uRooms;
vec3 roomAt(float id, vec2 k, vec3 r, vec2 flat2) { vec3 d = vec3(r.xy * flat2, max(r.z, .05)); vec2 t2 = (sign(d.xy) - k) / away0(d.xy); float t = min(min(t2.x, t2.y), 1. / d.z); vec3 p = vec3(k + d.xy * t, d.z * t); vec2 q = p.xy / (1. + p.z) * .5 + .5, cell = vec2(mod(id, 4.), floor(id / 4.)), uv = (cell + clamp(vec2(q.x, 1. - q.y), .012, .988)) / 4.; vec3 c = textureLod(uRooms, uv, 0.).rgb; return c * c * 2.3; }
`;
export const THING_FS = NIGHT + ROOM + /* glsl */`
in vec3 vP, vN, vC; in vec2 vKey, vF; in vec4 vR; flat in float vSeed; in float vM, vA, vUp, vH; out vec4 o; uniform float uSignal, uPeak;
void main() {
  if (uMir > .5 && vH < 0.) discard; int m = int(vM + .5); vec2 vK = clamp(vKey, -1., 1.); vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN + 1e-5); if (!gl_FrontFacing && (m == 9 || m == 20 || m == 16)) N = -N * .4 + vec3(0., .5, 0.);
  vec4 nz = texture(uNoise, vF * .13 + vSeed), nf = texture(uNoise, vF * .55 + vSeed * 3.); float up = N.y * .5 + .5, gloss = .25, snow = snowAt(vR.x), soft = 0., dawnK = 1. - .55 * uDawn; vec3 alb = vec3(.2), g = vec3(0.), warm = vec3(1.0, .47, .13);
  if (m == 0) { alb = vec3(.040, .027, .020) * (.7 + .8 * texture(uNoise, vF * vec2(.7, .06) + vSeed).r); gloss = .5; }                                                                                  // dark timber
  else if (m == 1) { alb = vec3(.150, .085, .042) * (.6 + .8 * texture(uNoise, vF * vec2(.9, .07) + vSeed).r); gloss = .4; }                                                                             // light timber
  else if (m == 2) alb = vec3(.36, .32, .26) * (.70 + .45 * nz.r) * mix(.6, 1., smoothstep(-.5, 1.6, vUp + nz.g));                                                                                        // plaster, dirty at the foot
  else if (m == 3) {                                                                                   // sliding screens of paper with the lamp of the room behind them
    vec2 k = vK * .5 + .5; float up2 = step(vK.y, .7) * 0., on = step(.16, h21(floor(vF * vec2(.55, .4)) + vSeed * 31.)), panes = 2., lx = abs(fract(k.x * 4.) - .5), ly = abs(fract(k.y * 5.) - .5), bar = max(smoothstep(.41, .47, lx), smoothstep(.43, .48, ly)) * exp(-D * .018), post_ = smoothstep(.030, .018, abs(k.x - .5));
    float glow = .55 + .65 * exp(-dot((k - vec2(.5, .62)) * vec2(1.1, 1.6), (k - vec2(.5, .62)) * vec2(1.1, 1.6)) * 3.); float shade_ = smoothstep(.34, .30, k.y + .06 * sin(k.x * 9. + vSeed * 20.)) * .35 * step(.5, fract(vSeed * 7.));                    // things on the floor of the room throw soft shadows on the paper
    g = mix(vec3(1.55, .78, .26), vec3(1.7, 1.02, .46), fract(vSeed * 13.)) * glow * on * (1. - .86 * bar) * (1. - .92 * post_) * (1. - shade_) * 1.35 * dawnK; alb = mix(vec3(.10, .09, .08), vec3(.03, .02, .015), max(bar, post_));
  }
  else if (m == 4) { float e = vK.y, rib = .82 + .18 * cos(e * 34.) * exp(-D * .05), nv = sat(dot(N, V)); g = mix(vec3(1.9, .42, .07), vec3(3.4, 1.55, .46), smoothstep(-1., .4, e) * (.4 + .6 * nv)) * rib * (.72 + .4 * nv) * (.93 + .07 * sin(uTime * 2.3 + vSeed * 50.)) * mix(1., .62, uDawn); g *= mix(vec3(1.), vC, .5) ; alb = vec3(.16, .07, .03); }                                                                              // a paper lantern
  else if (m == 5) { float st = texture(uNoise, vec2(vK.x * 9. + vSeed, vK.y * .55)).r, ly = fract(vK.y * 4.5 + nz.r * .3); alb = mix(vec3(.080, .066, .044), vec3(.175, .145, .095), st) * (.62 + .5 * ly) * (.8 + .4 * nf.r); alb = mix(alb, vec3(.050, .075, .030), smoothstep(.55, .75, nz.r + .12 * vK.y) * .75); soft = .3; gloss = .05; }                                        // thatch with moss
  else if (m == 6) { float x = vK.x * 12. / .42, y = vK.y * 6.5; float r = abs(fract(x) - .5) * 2., row = fract(y); alb = vec3(.052, .058, .076) * (.55 + .75 * (1. - r * r)) * (.70 + .5 * smoothstep(.0, .25, row)) * (.8 + .5 * h21(floor(vec2(x, y)))); gloss = .95 * (1. - r * .6); alb = mix(alb, vec3(.045, .062, .035), smoothstep(.60, .78, nz.r) * .5); }                          // round tiles
  else if (m == 7) { vec2 q = vF / vec2(1.05, .52); q.x += .5 * mod(floor(q.y), 2.) + .2 * h11(floor(q.y)); vec2 f = abs(fract(q) - .5), id = floor(q); float j = smoothstep(.5, .455, f.x) * smoothstep(.5, .42, f.y); alb = mix(vec3(.105, .105, .115), vec3(.20, .195, .19), h21(id + vSeed)) * (.65 + .6 * nf.r) * mix(1., mix(.40, 1., j), exp(-D * .012)); alb = mix(alb, vec3(.052, .070, .036), smoothstep(.56, .74, nz.r + .10 * (1. - j)) * .8 * (1. - .75 * uDawn)); }   // hewn stone, moss in the joints
  else if (m == 8) { vec4 q = texture(uNoise, vP.xz * .16 + vP.y * .11); alb = mix(vec3(.075, .08, .097), vec3(.20, .195, .20), smoothstep(.25, .75, q.r)) * (.7 + .5 * nf.r); alb = mix(alb, vec3(.045, .068, .034), smoothstep(.50, .66, q.r * .6 + N.y * .30) * .85 * (1. - .7 * uDawn)); }                                                                                     // rock
  else if (m == 9) { float tip = vK.x; alb = mix(vec3(.010, .026, .022), mix(vec3(.030, .072, .046), vec3(.050, .080, .040), fract(vSeed * 5.)), tip) * (.65 + .7 * nf.r); soft = .55; gloss = .06; alb = mix(alb, alb * vec3(1.35, .95, .6), uDawn * .5); }                                                                                       // needles
  else if (m == 10) alb = vec3(.052, .037, .028) * (.5 + 1. * texture(uNoise, vF * vec2(1.6, .3) + vSeed).r);
  else if (m == 11) { alb = vec3(.05, .055, .065); gloss = 1.; }
  else if (m == 12) g = vec3(3.6, 4.0, 4.6);
  else if (m == 13) g = vec3(4.8, 1.95, .45) * dawnK;
  else if (m == 14) { float k = floor(vK.x * 4. + .5), e = vK.y, on = uSignal > 3.5 ? 1. : step(k, uSignal - .5), rib = .84 + .16 * cos(e * 40.); vec3 c = uSignal > 3.5 ? vec3(.35, 3.2, 1.1) : vec3(4.4, .50, .10); g = mix(vec3(.10, .05, .025), c * (.6 + .5 * sat(dot(N, V))), on) * rib; alb = vec3(.30, .20, .12); }      // the three start lanterns: red one by one, then all green
  else if (m == 15) { alb = vec3(.30, .026, .014) * (.7 + .5 * nz.r); gloss = .9; }
  else if (m == 16) { float st = step(.0, sin(vK.y * 13. + abs(vK.x) * 2.5)), nv = abs(dot(N, V)); alb = mix(vC, mix(vec3(.75, .70, .62), vC * .35, step(vC.r + vC.g + vC.b, .4)), st * step(1.5, vR.w)); if (vR.w < 1.5) alb = mix(vec3(.030, .055, .17), vec3(.62, .58, .50), smoothstep(.36, .33, abs(length(vK * vec2(1., .9) - vec2(0., .1)) - .0))); soft = .8; g = alb * uSunCol * .16 * (1. - nv * .5); gloss = .05; }    // cloth, light comes through
  else if (m == 17) { vec2 k = vK; float a = abs(fract(k.x * 1.5 - abs(k.y) * .55) - .5), on = smoothstep(.20, .23, a); vec3 h = heads(vP, vec3(0., 1., 0.), 1.); alb = mix(vec3(.02), vec3(.80, .50, .10), on); g = vec3(1.9, .95, .20) * on * (.55 + 1.3 * min(dot(h, vec3(.33)), .9)) * mix(1., .7, uDawn); }                                                                        // arrows that throw the head lamps back
  else if (m == 18) { alb = vec3(.70, .77, .90) * (.9 + .15 * nz.r); soft = .25; snow = 0.; }
  else if (m == 19) { alb = vec3(.32, .22, .085) * (.45 + 1.0 * texture(uNoise, vF * vec2(.35, 1.9) + vSeed).r); soft = .3; }
  else if (m == 20) { alb = mix(vec3(.018, .038, .014), vec3(.075, .120, .035), vK.x) * (.7 + .5 * vSeed); alb = mix(alb, vec3(.26, .19, .085) * (.5 + .6 * vK.x), uDawn); soft = .6; gloss = .1; }
  else if (m == 21) { float line = smoothstep(.03, .0, abs(fract(vF.y / 1.25) - .5) * 1.25) + smoothstep(.03, .0, abs(fract(vF.x / 2.0) - .5) * 2.0); alb = vec3(.155, .165, .185) * (.55 + .7 * nz.r) * (1. - .35 * sat(line)); alb *= mix(1., .62, smoothstep(.5, .8, texture(uNoise, vF * vec2(.5, .05) + vSeed).r)); }                                               // concrete with water stains
  else if (m == 22) alb = vec3(.012);
  else if (m == 23) alb = vec3(.22, .16, .09);
  else if (m == 24) { vec2 t = normalize(vec2(-N.z, N.x)); vec3 r = vec3(dot(-V.xz, t), -V.y, max(dot(V, N), .06)); float id = 5. + 3. * step(.5, h21(floor(vF * .3) + vSeed)) + floor(h21(floor(vF * .4) + vSeed * 77.) * 3.); g = roomAt(id, vK, r, vec2(.7, .85)) * vec3(1.25, .95, .66) * 1.15 * dawnK; float F = pow(1. - sat(dot(N, V)), 5.); g += skyBase(reflect(-V, N)) * F * .3; alb = vec3(.02); }                     // a lit room behind glass
  else if (m == 25) { float e = vK.y * .5 + .5, nv = sat(dot(N, V)); g = mix(vec3(4.4, 1.75, .42), vec3(1.7, .50, .15), smoothstep(.0, .9, e)) * (.6 + .55 * nv) * (.86 + .14 * sin(uTime * 7. + vSeed * 60.) * sin(uTime * 4.3 + vSeed * 90.)) * mix(1., .62, uDawn); alb = vec3(.20, .10, .06); soft = .6; }                                                             // a sky lantern: fire below, paper above
  else if (m == 26) { alb = vec3(.35, .48, .62); g = (skyBase(vec3(N.x, abs(N.y), N.z)) * .5 + uMoonL * .15) * .8; gloss = 3.; }
  else if (m == 27) { alb = vec3(.30, .17, .06); gloss = 4.; g = vec3(.75, .42, .12) * skyBase(reflect(-V, N) * vec3(1., sign(N.y + .5), 1.)) * .9; }
  // snow lies on what looks up
  float cap = max(snow, m == 8 ? uDawn * .75 : 0.) * smoothstep(.28, .62, N.y + (nz.r - .5) * .5 + (m == 9 ? vK.x * .35 - .1 : 0.)); if (m == 3 || m == 4 || m == 13 || m == 14 || m == 17 || m == 24 || m == 25 || m == 26) cap = 0.; alb = mix(alb, vec3(.68, .75, .89), cap); soft = mix(soft, .25, cap); gloss = mix(gloss, .1, cap);
  float ndm = dot(N, uMoon.xyz), nds = dot(N, uSun); vec3 st = groundAt(vR.x, clamp(vR.y, -17., 17.)) * exp(-max(vR.z, 0.) / 9.) * min(vR.w, 1.) * smoothstep(28., 12., abs(vR.y));
  vec3 L = (uAmb * (.34 + .66 * up) + uMoonL * uMoon.w * .10) * vA * mix(1., 1.2, cap) + uSunCol * pow(1. - sat(dot(N, V)), 3.) * sat(.3 - dot(N, V) * .3 + .5 * dot(-V, uSun)) * .55 * vA + uMoonL * uMoon.w * sat((ndm + soft) / (1. + soft)) * (.25 + .75 * vA) + uSunCol * sat((nds + soft) / (1. + soft)) * .8 * (.4 + .6 * vA) + st * (.75 - .35 * N.y) * vA + heads(vP, N, .25 + soft * .5) * (.35 + .65 * vA);
  if (m == 9 || m == 20) { float back = pow(sat(dot(-V, uMoon.xyz)), 5.), bs = pow(sat(dot(-V, uSun)), 6.); L += (uMoonL * uMoon.w * back * 1.2 + uSunCol * bs * 1.3) * vK.x; }                                    // light through the thin tips
  vec3 R = reflect(-V, N); float F = .03 + .5 * pow(1. - sat(dot(N, V)), 5.); g += (skyBase(vec3(R.x, abs(R.y), R.z)) + st) * F * vA * gloss * 1.6;
  vec3 c = haze(alb * L, g, vP); o = vec4(sane(c), uMir > .5 ? vH : 1.);
}`;
/* A soft light around a lamp, chosen by distance like everything else here. */
export const GLOW_VS = /* glsl */`in vec4 iA, iB, iC, iD; out vec2 vQ; out vec3 vC; void main() { vec3 p = iA.xyz; if (uMir > .5) p.y = 2. * iB.w - p.y; vec4 v = viewMatrix * vec4(p, 1.); float D = length(v.xyz); vQ = position.xy; vC = iC.rgb * smoothstep(1.5, 9., D) * exp(-D * (.0020 + uHaze.x * .35)) * (1. - .75 * uDawn); v.xy += position.xy * iB.x * (1. + D * .0025); v.xyz *= 1. - .5 / max(D, 1.); gl_Position = projectionMatrix * v; if (uMir > .5) gl_Position.y = -gl_Position.y; vH = 1.; }`;
export const GLOW_FS = 'in vec2 vQ; in vec3 vC; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; float k = 1. - r; o = vec4(vC * k * k * (.25 + .75 * k * k), 0.); }';

export const SEA_VS = SEA_AT + /* glsl */`
uniform vec2 uFan; out vec3 vP; out float vD;
void main() { float r = position.y, c = cos(position.x), s = sin(position.x); vec2 d = vec2(uFan.x * c - uFan.y * s, uFan.y * c + uFan.x * s), w = uCam.xz + d * r; vD = r; vP = vec3(w.x, mix(seaTop(w, clamp(log2(r / 260.), 0., 5.)), uCam.y + r * .0006, smoothstep(5200., 9300., r)), w.y); vH = 1.; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
export const SEA_FS = SEA_AT + /* glsl */`
in vec3 vP; in float vD, vH; out vec4 o;
void main() {
  vec3 V = uCam - vP; float D = length(V); vec3 col = seaColour(vP.xz, V / D, D);
  vec3 h = haze(col, vec3(0.), vP); o = vec4(sane(h), 1.);
}`;

/* ------------------------------------------------------------------ falling things: the water of the fall and the snow of the avalanche. u along, v down the sheet in metres */
export const FALL_VS = /* glsl */`in vec3 aF; out vec3 vP, vF; void main() { vP = position; vF = aF; gl_Position = lay(position, aF.z); }`;
export const FALL_FS = NIGHT + /* glsl */`
in vec3 vP, vF; in float vH; out vec4 o; uniform vec4 uFront;                     // uFront: snow only. x: up to which metre it has come down, y: how much, z: speed
void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V); V /= D; float u = vF.x, v = vF.y, t = uTime;
#ifdef SNOWFALL
  float w1 = texture(uNoise, vec2(u / 21., v / 46. - t * .62)).r, w2 = texture(uNoise, vec2(u / 6.7 + .3, v / 19. - t * 1.25)).r, w3 = texture(uNoise, vec2(u / 2.3, v / 8. - t * 2.4)).r, body = w1 * .5 + w2 * .32 + w3 * .22, come = smoothstep(uFront.x + 26., uFront.x - 10., u + (w1 - .5) * 30.) * uFront.y;
  float a = smoothstep(.80 - come * .74, 1.0 - come * .70, body + .12) * smoothstep(0., 3., v); vec3 lit = vec3(.52, .64, .95) + uSunCol * .20 + uSkyHor * .30, c = lit * (.26 + 1.15 * smoothstep(.25, .80, body));
#else
  // ropes of water with dark gaps between them, thicker in the middle; they fray on the way down and hit the pool as foam
  float across = u - (u > ${glf(AT.fall + 36)} ? 37. : 0.) - ${glf(AT.fall)}, edge = 1. - abs(across) / 34., low = smoothstep(34., 62., v), n0 = texture(uNoise, vec2(u / 13., .5)).r, ropes = texture(uNoise, vec2(u / 4.6 + sin(v * .07 + u) * .03, v / 240. - t * .05)).r, w1 = texture(uNoise, vec2(u / 5.2 + sin(v * .06) * .05, v / 34. - t * .55)).r, w2 = texture(uNoise, vec2(u / 1.7, v / 15. - t * 1.05)).r, w3 = texture(uNoise, vec2(u / .62, v / 6.5 - t * 1.9)).r;
  float strands = smoothstep(.10, .50, edge * .9 + (n0 - .5) * .9 + (ropes - .5) * .9), body = w1 * .40 + w2 * .34 + w3 * .30 + (ropes - .5) * .5, a = smoothstep(.29, .54, body + (strands - .5) * .6 + low * .06) * smoothstep(0., .3, strands); a *= smoothstep(2.2, 7., D);
  float back = pow(sat(dot(-V, uMoon.xyz)), 3.), white = smoothstep(.40, .86, body + low * .16); vec3 G = groundAt(clamp(u, ${glf(CUT.from + 4)}, ${glf(CUT.to - 4)}), -13.) * exp(-max(vP.y - vF.z - 1., 0.) / 8.);
  vec3 L = uAmb * .85 + uMoonL * uMoon.w * (.50 + 1.4 * back + .55 * low) + G * .42 + heads(vP, V, 1.) * .8; vec3 c = L * mix(vec3(.10, .17, .26), vec3(1.02, 1.08, 1.12), white * white * .75 + white * .25);
#endif
  c = haze(c, vec3(0.), vP); if (uMir > .5) { if (a < .35) discard; o = vec4(sane(c), vH); } else o = vec4(sane(c) * a, a);
}`;

/* ------------------------------------------------------------------ mist: soft cards that turn, drift and take the light of where they are. iA place, size. iB colour, how thick. iC turn, floor below, noise place, kind (0 mist, 1 snow dust: billowing) */
export const MIST_VS = NIGHT + /* glsl */`in vec4 iA, iB, iC; out vec2 vQ, vS, vUp; out vec4 vC; out float vY; flat out float vKd; void main() {
  vec3 p = iA.xyz; vUp = position.xy; p.xz += vec2(sin(uTime * .13 + iC.x * 3.), cos(uTime * .11 + iC.x * 5.)) * iA.w * .25; vec4 v = viewMatrix * vec4(p, 1.); float D = -v.z, a = iC.x + uTime * .03 * sin(iC.x * 9.), c = cos(a), s = sin(a); vec2 q = position.xy * iA.w * vec2(1.25, .8); vQ = mat2(c, s, -s, c) * position.xy; v.xy += q; vY = (p.y + q.y - iC.y) / max(iA.w * .35, .1); vS = iC.zz + vec2(uTime * .008, uTime * -.012) * (1. + iC.w * 6.); vKd = iC.w;
  vC = iB; vec3 r = p - uHeadP[0].xyz; float f = max(dot(r, uHeadD[0].xyz), 0.); vec3 off = r - uHeadD[0].xyz * f; float lamp = uHeadP[0].w * smoothstep(2., 20., f) * exp(-f * .022) * exp(-dot(off, off) / (30. + f * f * .10 + iA.w * iA.w)); vC.rgb += vec3(1., .95, .85) * lamp * .34; vC.a *= smoothstep(iA.w * .30, iA.w * 1.5 + 3., D) * exp(-D * .0022); vec4 g = projectionMatrix * v; gl_Position = g; vH = 1.; }`;
export const MIST_FS = /* glsl */`in vec2 vQ, vS; in vec4 vC; in float vY; flat in float vKd; out vec4 o; in vec2 vUp;
void main() {
  float r = length(vQ); if (r > 1.) discard; vec4 n = texture(uNoise, vQ * .14 + vS), m = texture(uNoise, vQ * .37 - vS * 1.7); float d = n.r * .7 + m.r * .3, a; vec3 c = vC.rgb;
  if (vKd < .5) { a = (1. - r) * smoothstep(1., .55, r) * smoothstep(.18, .78, d + (1. - r) * .30); a = 1. - exp(-a * vC.a * smoothstep(.0, 1., vY) * 1.7); c *= .74 + .55 * d; }
  else {                                                         // snow dust: heads like a cauliflower, light on top, blue below
    float h1 = texture(uNoise, vQ * .075 + vS * .7).g, h2 = texture(uNoise, vQ * .17 + vS * 1.3).g, heads_ = n.r * .34 + h1 * .46 + h2 * .24, e = heads_ + (1. - r) * .95 - .76; a = smoothstep(.0, .30, e) * vC.a * smoothstep(.0, 1., vY); c *= mix(vec3(.50, .58, .78), vec3(1.12, 1.10, 1.06), sat(.42 + .50 * vUp.y + (heads_ - .60) * 1.9)); }
  o = vec4(sane(c) * a, a);
}`;

/* ------------------------------------------------------------------ snow in the air, a box of flakes that travels with the camera */
export const FLAKE_VS = NIGHT + /* glsl */`in vec4 iA; uniform vec3 uRun, uVel; uniform float uSnowK; out vec2 vQ; out vec4 vC; void main() {
  vec3 box = vec3(34., 20., 34.), p = (fract(iA.xyz - uRun / box) - .5) * box; p.x += sin(uTime * 1.3 + iA.w * 40.) * .5; p += normalize(vec3(uHeadD[0].x, 0., uHeadD[0].z) + 1e-4) * 9.; float D = length(p); vec3 a = uCam + p, d = uVel * .0062, e = normalize(-p); float L = length(d), w = (.016 + .022 * fract(iA.w * 7.)) * (1. + D * .03); vec3 dir = L > w ? d / L : vec3(0., 1., 0.), sd = normalize(cross(dir, e)), up = L > w ? dir : normalize(cross(e, sd)); vec3 q = a + sd * position.x * w + up * position.y * max(w, L * .5); vQ = position.xy;
  vec3 r = a - uHeadP[0].xyz; float f = max(dot(r, uHeadD[0].xyz), 0.), lamp = uHeadP[0].w * exp(-dot(r - uHeadD[0].xyz * f, r - uHeadD[0].xyz * f) / (4. + f * f * .09)) * exp(-f * .05); vC = vec4(uAmb * .55 + uMoonL * uMoon.w * .3 + vec3(1., .95, .86) * lamp * 1.1, 1.) * step(iA.w, uSnowK) * smoothstep(1.2, 4., D) * smoothstep(17., 9., D) * min(1., .55 + w / max(L, w)); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); vH = 1.; }`;
export const FLAKE_FS = 'in vec2 vQ; in vec4 vC; out vec4 o; void main() { float r = dot(vQ, vQ); if (r > 1.) discard; o = vec4(vC.rgb * (1. - r) * .9, 0.); }';
/* head lamps as bodies of light in the mist: a cone for each car that has its lamps on */
export const BEAM_VS = NIGHT + /* glsl */`in vec4 iA; out vec3 vP; out vec2 vQ; out float vK; void main() { int i = int(iA.x + .5); vec4 P = uHeadP[i], Dd = uHeadD[i]; float L = iA.y, f = position.y * L, w = .30 + f * .17; vec3 d = Dd.xyz, r = normalize(vec3(-d.z, 0., d.x)), u = cross(r, d); vec3 p = P.xyz + r * iA.z + d * (f + .1) + (r * position.x + u * position.z * .55) * w; vP = p; vQ = vec2(position.y, 0.); vec3 n = r * position.x + u * position.z, V = normalize(uCam - p); vK = P.w * pow(abs(dot(n, V)), 1.6); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); vH = 1.; }`;
export const BEAM_FS = 'uniform float uThick; in vec3 vP; in vec2 vQ; in float vK; out vec4 o; void main() { float D = length(uCam - vP), n = texture(uNoise, vP.xz / 9. + uTime * .05).r; o = vec4(vec3(1., .94, .82) * max(vK, 0.) * uThick * pow(sat(1. - vQ.x), 1.8) * (.5 + n) * smoothstep(1.5, 7., D) * exp(-D * .006), 0.); }';

/** Goes into the shared sky: inside a cloud there is no sky. */
export const SKY = 'uniform float uWhite; vec3 skyMore(vec3 d, vec3 c, float cover) { return mix(c, mix(uHazeA, uHazeB, .5 + .5 * sin(d.x * 3.)) * (.86 + .34 * d.y), uWhite); }';
