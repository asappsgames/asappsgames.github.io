// GLSL of Rain forest. It stands behind the chunks AIR and LAY of ../../shaders.js and uses their sky, haze and street light.
// What makes the forest: light comes from few places and always through something. FOREST holds all of it:
//   heads()   head lamps of the cars          leaves()  sun that finds a hole in the roof of leaves, the same spots on ground, trunks and cars
//   flies()   the green glow of the fireflies  roof     the leaves overhead are drawn in the sky itself (SKY), they cost no triangle
// Blocks stand on one line in places: comments there only at the end of a line.
import { AT, CUT, GIANT } from './shape.js';
import { glf } from '../../util.js';

export const LAMPS = 3;                                          // head lamps that reach beyond the road: the player and the two nearest rivals
const SUNF = 'uniform float uBack;\n#define uSunF (uSunCol * uBack)\n';
export const FOREST = /* glsl */`
#ifdef LOW
#define uFine 0.
#endif
uniform vec4 uHeadP[${LAMPS}], uHeadD[${LAMPS}]; uniform vec3 uRay; uniform float uOpen, uFly, uBack;
#define uSunF (uSunCol * uBack)
// uBack: the cars drive in the shade and get only a part of the sun (uSunCol is theirs); everything that belongs to the forest takes it back
//      // uRay: towards the sun as the forest sees it. uOpen: 1 where no roof is above
vec3 heads(vec3 p, vec3 N, float wrap) {
  vec3 s = vec3(0.); for (int i = 0; i < ${LAMPS}; i++) { if (i > 0 && uFine < 1.5) break; float k = uHeadP[i].w; if (k < .01) continue; vec3 r = p - uHeadP[i].xyz; float f = dot(r, uHeadD[i].xyz); if (f < .5 || f > 110.) continue; vec3 a = r - uHeadD[i].xyz * f; float w = 1.9 + f * .34, up = 1.5 + f * .20, e = exp(-(dot(a.xz, a.xz)) / (w * w)) * exp(-(a.y * a.y) / (up * up)), n = sat((dot(N, -r) / (length(r) + .1) + wrap) / (1. + wrap)); s += vec3(1.0, .94, .80) * k * e * n * smoothstep(.5, 5., f) * 36. / (18. + f + f * f * .050); } return s;
}
float roofless(float s) { return max(smoothstep(${glf(AT.rim - 40)}, ${glf(AT.rim + 6)}, s) * (1. - smoothstep(${glf(AT.far + 40)}, ${glf(AT.far + 120)}, s)), smoothstep(${glf(AT.treeEnd - 60)}, ${glf(AT.crown)}, s)); }
// spots of sun: the hole a ray came through, looked up where it crosses the roof
float leaves(vec3 p, float s) { if (uSunCol.r < .01) return 0.; float open_ = roofless(s); if (open_ > .99) return 1.; vec2 q = p.xz + uWrap.yz - uRay.xz / max(uRay.y, .12) * p.y; float a = texture(uNoise, q / 37.).r, b = uFine > .5 ? texture(uNoise, q / 9.5 + .31).r : .5; return mix(smoothstep(.56, .70, a * .62 + b * .40), 1., open_); }
// lightning behind the rain: for a blink every trunk stands against bright mist
vec3 flash(vec3 c, vec3 alb, vec3 N, float D) { return c + uBolt * (vec3(.62, .84, 1.) * alb * (1.2 + 1.6 * sat(N.y)) + vec3(.16, .27, .32) * (1. - exp(-D * .016))) * 2.2; }
// the haze of the game without asking for the sky behind it where there is none
vec3 mist8(vec3 lit, vec3 glow, vec3 wp) { if (uHaze.z > .02) return haze(lit, glow, wp); vec3 v = wp - uCam; float D = length(v), od = optical(wp, D), z = .5 + .5 * sin(wp.x * .0045 + wp.z * .0072 + 1.1); vec3 X = exp(-od * vec3(.92, 1., 1.12)); return lit * X + glow * exp(-od * .55) + mix(uHazeA, uHazeB, z * z * (3. - 2. * z)) * (1. - X); }
vec3 flies(vec3 p, float s) { float k = uFly * smoothstep(${glf(AT.fire - 50)}, ${glf(AT.fire + 70)}, s) * (1. - smoothstep(${glf(AT.fireEnd - 60)}, ${glf(AT.fireEnd + 50)}, s)); if (k < .01) return vec3(0.); float n = texture(uNoise, p.xz / 31. + uTime * .012).r; return vec3(.42, .74, .13) * k * (.20 + 1.3 * n * n); }
`;

/* ------------------------------------------------------------------ the ground: leaf litter, mud, moss, roots; rock where it is steep. aS: metre, lat, height of the road there. aN.w: 1 beside the road */
export const LAND_VS = /* glsl */`in vec4 aN; in vec3 aS; out vec3 vP, vN, vS; out float vE; void main() { vP = position; vN = aN.xyz; vE = aN.w; vS = aS; gl_Position = lay(position, aS.z); }`;
export const LAND_FS = FOREST + /* glsl */`
in vec3 vP, vN, vS; in float vE, vH; out vec4 o;
void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN); float steep = 1. - N.y, fine = exp(-D * .03); vec2 q = vP.xz, w = vec2(q.x * .8 + q.y * .7, vP.y * 1.2); float st = smoothstep(.28, .50, steep);
  vec4 a = texture(uNoise, q / 31.), b = texture(uNoise, st > .5 ? w / 6.3 : q / 5.7), c = texture(uNoise, st > .5 ? w / 1.7 : q / 1.35); c = mix(vec4(.5), c, exp(-D * .020)); b = mix(vec4(.5), b, .25 + .75 * exp(-D * .007)); N = normalize(N + (vec3(c.b, .5, c.a) - .5) * 1.4 * fine + (vec3(b.b, .5, b.a) - .5) * .8 * exp(-D * .014));      // small patterns fade with distance, or one sees that they repeat
  vec3 mud = mix(vec3(.050, .028, .015), vec3(.090, .046, .020), b.r) * (.6 + .8 * c.r), litter = mix(vec3(.052, .034, .016), vec3(.118, .080, .034), smoothstep(.35, .75, c.g)) * (.55 + .8 * c.r), moss = mix(vec3(.016, .040, .010), vec3(.050, .095, .018), b.r) * (.6 + .8 * c.r);
  litter = mix(moss * .8, litter, .35 + .65 * fine) * mix(.62, 1., fine); moss *= mix(.70, 1., fine); vec3 alb = mix(litter, moss, smoothstep(.36, .60, a.r * .6 + b.g * .42 + .06 * (1. - fine))); alb = mix(alb, mud, smoothstep(.45, .95, vE + (b.r - .5) * .5) * .85);
  float layers = st > .01 ? texture(uNoise, vec2(vP.y / 9. + b.r * .3, .61)).r : .5; vec3 stone = mix(vec3(.050, .052, .050), vec3(.150, .145, .130), b.r * .6 + layers * .45) * (.65 + .6 * c.r); stone = mix(stone, moss * 1.15, smoothstep(.40, .62, a.r * .45 + c.g * .25 + N.y * .45)); alb = mix(alb, stone, st);
  float wet = smoothstep(.55, .75, b.g * .6 + a.g * .5) * (1. - st) * .8 * sat(uHaze.x * 300.); float sunny = leaves(vP, vS.x);
  vec3 L = uAmb * (.35 + .65 * (N.y * .5 + .5)) * (.75 + .5 * a.r) + uSunF * sat(dot(N, uRay) * .85 + .15) * sunny + flies(vP, vS.x) * 1.2 + heads(vP, N, .25);
  vec3 G = groundAt(vS.x, clamp(vS.y, -17.5, 17.5)) * smoothstep(28., 8., abs(vS.y)) * exp(-abs(vP.y - vS.z) * .16); L += G * (1.4 + .4 * N.y); vec3 g = (uSkyTop * .25 + G * .3) * wet * pow(1. - sat(dot(N, V)), 3.) * .7;
  o = vec4(sane(flash(mist8(alb * L, g, vP), alb, N, D)), uMir > .5 ? vH : 1.);
}`;

/* ------------------------------------------------------------------ wood that is one piece: the hollow trunk one drives through, and the giant the road winds around. aW: u along or around in metres, v, inside (1), how open to the sky */
export const TRUNK_VS = /* glsl */`in vec4 aW; in vec3 aS; out vec3 vP, vN, vS; out vec4 vW; void main() { vP = position; vN = normal; vW = aW; vS = aS; gl_Position = lay(position, aS.z); }`;
export const BARKS = /* glsl */`
// bark as height: long plates with cracks between them. q: metres across, metres along. x height, y crack
vec2 bark(vec2 q, float k) { if (k < .25) return vec2(.5, 0.); vec4 a = texture(uNoise, q / vec2(1.7, 9.)), b = uFine > .5 ? texture(uNoise, q / vec2(.55, 3.1) + .4) : vec4(.5); float c = abs(a.r + (b.r - .5) * .45 - .5); return vec2(a.r * .5 + b.r * .5, smoothstep(.11, .02, c) * k); }
vec3 barkColour(vec2 q, vec3 p, float up, float k, float D, out float h) {
  vec2 b = bark(q, exp(-D * .012)); vec4 m = texture(uNoise, q / vec2(5.2, 7.7) + .2), l = D < 90. && uFine > .5 ? texture(uNoise, q / 1.1 + .7) : vec4(.5); h = b.x; vec3 c = mix(vec3(.062, .046, .034), vec3(.165, .130, .098), b.x) * (1. - .72 * b.y); c = mix(c, vec3(.200, .195, .165) * (.6 + .6 * l.r), smoothstep(.60, .74, m.g * .7 + l.r * .35) * .55);                                  // pale lichen
  return mix(c, mix(vec3(.018, .044, .010), vec3(.062, .112, .020), l.r), smoothstep(.40, .66, m.r * .62 + up + k) * .92);                                                                                                                                                                                    // moss in cushions, thick at the foot
}`;
export const TRUNK_FS = FOREST + BARKS + /* glsl */`
in vec3 vP, vN, vS; in vec4 vW; in float vH; out vec4 o;
void main() {
  if (uMir > .5 && vH < 0.) discard; vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N; vec3 T = normalize(cross(N, abs(N.y) > .8 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))); float h, inside = vW.z; vec3 alb;
  if (inside > .5) { vec4 a = texture(uNoise, vW.xy / vec2(6.5, .9)), b = texture(uNoise, vW.xy / vec2(1.6, .28) + .3), m = texture(uNoise, vW.xy / 4.3); alb = mix(vec3(.105, .050, .020), vec3(.300, .165, .070), a.r * .6 + b.r * .4) * (.55 + .6 * b.g); alb = mix(alb, vec3(.040, .060, .018), smoothstep(.64, .80, m.r) * .6); N = normalize(N + T * (b.b - .5) * .8 + vec3(0., (a.a - .5) * .5, 0.)); }              // rotten heartwood, fibres along the trunk
  else { float big = mix(1., .30, step(3500., vS.x)); alb = barkColour(vW.yx * big, vP, (vW.w - .5) * .35 + N.y * .22, smoothstep(26., 0., vP.y - vS.z) * .10, D, h); float e = .05, hx = bark(vW.yx * big + vec2(e, 0.), 1.).x, hy = bark(vW.yx * big + vec2(0., e), 1.).x; float rough = exp(-D * .03) * mix(1., .35, step(3500., vS.x)) * smoothstep(.0, .35, abs(dot(N, V))); N = normalize(N + T * (h - hx) * 2.4 * rough + vec3(0., 1., 0.) * (h - hy) * 1.2 * rough); }
  float sunny = leaves(vP, vS.x) * (1. - inside * .4), ao = mix(1., .16 + .84 * vW.w, inside); vec3 st = groundAt(vS.x, clamp(vS.y, -17., 17.)) * exp(-max(vP.y - vS.z - 1., 0.) / (inside > .5 ? 7. : 9.)) * smoothstep(30., 12., abs(vS.y));
  vec3 L = uAmb * (.35 + .65 * (N.y * .5 + .5)) * ao + uSunF * sat(dot(N, uRay)) * sunny * mix(1., vW.w, inside) + flies(vP, vS.x) + st * (inside > .5 ? 1.25 : .7) + heads(vP, N, .3) * (.5 + .5 * ao) + uSunF * pow(1. - sat(dot(N, V)), 4.) * sat(.2 + .8 * dot(-V, uRay)) * .30 * ao * sunny;
  vec3 R = reflect(-V, N), g = ((uFine > 1.5 ? skyBase(vec3(R.x, abs(R.y), R.z)) : uAmb * .5) * (1. - inside) * .5 + st * .3) * (.03 + .3 * pow(1. - sat(dot(N, V)), 5.)) * sat(uHaze.x * 260.);
  vec3 c = alb * L; if (inside > .5) { vec3 r = vP - uHeadP[0].xyz - uHeadD[0].xyz * 7.; c += alb * vec3(1., .88, .66) * uHeadP[0].w * 5. * exp(-dot(r, r) / 200.); c = mix(c, mist8(c, g, vP), .30); } else c = mist8(c, g, vP); o = vec4(sane(c), uMir > .5 ? vH : 1.);      // the lamps fill the hollow with warm light; no mist from outside gets in
}`;

/* ------------------------------------------------------------------ the gorge: dark wet rock in beds, water that seeps down, moss on everything that looks up. The sun reaches one wall only, and only its upper half */
export const ROCK_FS = FOREST + /* glsl */`
in vec3 vP, vN, vS; in vec4 vW; in float vH; out vec4 o;
void main() {
  vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN), F = normalize(cross(dFdx(vP), dFdy(vP))); if (dot(F, V) < 0.) F = -F; if (dot(N, V) < -.2) N = -N; N = normalize(mix(N, F, .32)); float l = vW.x, v = vW.y, far_ = vW.z;
  vec4 a = texture(uNoise, vec2(l, v * 1.4) / 23.), b = texture(uNoise, vec2(l, v * 1.9) / 7.1 + .3), c = texture(uNoise, vec2(l, v * 1.5) / 2.3 + .6); float bed = texture(uNoise, vec2(v / 6.1 + a.r * .7, .37)).r, seam = smoothstep(.09, .02, abs(fract(v / 3.7 + a.r * 1.3 + b.r * .25) - .5) - .02), crack = smoothstep(.07, .015, abs(b.r - .5)) * exp(-D * .008);
  vec3 stone = mix(vec3(.012, .016, .019), vec3(.105, .108, .104), smoothstep(.30, .75, bed * .60 + b.r * .42)) * (.50 + .85 * c.r); stone *= (1. - .55 * seam) * (1. - .5 * crack); float up = smoothstep(.30, .62, N.y + (b.r - .5) * .34 + (a.g - .5) * .2), seep = smoothstep(.56, .72, texture(uNoise, vec2(l / 3.1, v / 90.)).r * .7 + a.g * .35) * (1. - up);
  vec3 moss = mix(vec3(.016, .046, .010), vec3(.060, .125, .018), c.r * .6 + b.g * .4); vec3 alb = mix(stone, moss, max(up * .95, smoothstep(.54, .74, a.r * .62 + b.r * .40) * .62)); alb = mix(alb, vec3(.012, .020, .018), seep * .7);
  // the edge of the shadow runs slantwise across the far wall; what hangs over the brink breaks it up
  float line = 19. + l * .11 + (a.g - .5) * 13., day = far_ * smoothstep(line + 2.5, line - 2.5, v) * smoothstep(-.6, 1.6, v + b.r * 2.); vec3 ray = normalize(vec3(uRay.x, .62, uRay.z) + .55 * vec3(uSunXZ.y, 0., -uSunXZ.x)); float nds = sat(dot(N, ray) * .95 + .05), wet = .35 + .65 * seep;
  vec3 L = uAmb * mix(vec3(.58, .86, 1.05), vec3(1.), vW.w * vW.w) * (.30 + .70 * vW.w) * (.35 + .65 * (N.y * .5 + .5)) * .92 + uSunF * nds * day * 1.25 + uSunF * vec3(.10, .075, .035) * (1. - far_) * vW.w;                                                            // the lit wall throws a little gold on the dark one
  vec3 H = normalize(V + ray), g = uSunF * pow(max(dot(N, H), 0.), 60.) * day * wet * .22 + (uAmb * .20 + uSkyMid * .16) * pow(1. - sat(dot(N, V)), 3.) * wet * (.4 + .6 * vW.w) * smoothstep(.35, .75, c.r); g += uSkyMid * smoothstep(.10, .85, reflect(-V, normalize(N + (vec3(c.r, b.r, a.r) - .5) * vec3(.7, 1.1, .7))).y) * wet * (1. - .8 * up) * (.45 + .55 * vW.w) * .085;      // the wet rock mirrors the strip of sky
  vec3 col = alb * L + g; col = mix(col, mist8(col, vec3(0.), vP), mix(.16, .40, vW.w)); float low = smoothstep(${glf(-46 + 15)}, ${glf(-46 - 1)}, vP.y + (a.r - .5) * 9.); col = mix(col, uAmb * vec3(.24, .30, .27) + uHazeA * .12, low * low * .66); o = vec4(sane(col), 1.);
}`;

/* ------------------------------------------------------------------ all things: plants, trees, houses, lanterns. One shader, a material number per corner (see plants.py) */
export const THING_VS = /* glsl */`
in float aMat, aAO; in vec2 aKey; in vec4 iA, iB, iC, iD; out vec3 vP, vN, vC; out vec2 vKey, vF; out vec4 vR; flat out float vSeed; out float vM, vA, vUp;
void main() {
  vec3 p = position * iB.xyz, n = normalize(normal / iB.xyz + 1e-5); float c = cos(iA.w), s = sin(iA.w), k = iC.a * 40.; int m = int(aMat + .5);
  if (m == 3 || m == 4 || m == 12) { float tip = aKey.x, big = length(p.xz) * .06 + .02, gust = .6 + .4 * sin(uTime * .7 + (iA.x + iA.z) * .05); vec3 q = p; q.y += sin(uTime * 1.7 + k + p.x * .8) * big * tip * gust; q.x += sin(uTime * 1.1 + k * 2. + p.y * .5) * big * .8 * gust; q.z += cos(uTime * 1.3 + k + p.z * .7) * big * .6 * gust;
    vec2 r = (iA.xz + vec2(c * p.x - s * p.z, s * p.x + c * p.z)) - uCam.xz; p = q; if (iD.y < 90.) p.y -= tip * .25 * exp(-dot(r, r) * .012) * sin(uTime * 23. + k); }                                                                                    // leaves breathe; they shake where the cars pass
  if (m == 17 || iD.w < 0.) { float a = sin(uTime * 1.1 + k) * .045, b = sin(uTime * .8 + k * 2.) * .035; p.x -= a * p.y; p.z -= b * p.y; }
  if (m == 16) p.x += sin(uTime * 2.6 + k + p.y * 1.4 - p.z * 2.) * .16 * abs(p.z);
  vec3 w = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; vN = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z); vP = w; vec2 t = normalize(vec2(-n.z, n.x) + 1e-5); vF = vec2(dot(p.xz, t), p.y); vM = aMat; vA = aAO; vKey = aKey; vC = iC.rgb; vSeed = iC.a; vUp = p.y;
  vR = vec4(iD.x - p.z * iD.z, iD.y + p.x * iD.z, p.y + iA.y - iB.w, abs(iD.w)); gl_Position = lay(w, iB.w);
}`;
const ROOM = /* glsl */`
uniform sampler2D uRooms;
vec3 roomAt(float id, vec2 k, vec3 r, vec2 flat2) { vec3 d = vec3(r.xy * flat2, max(r.z, .05)); vec2 t2 = (sign(d.xy) - k) / away0(d.xy); float t = min(min(t2.x, t2.y), 1. / d.z); vec3 p = vec3(k + d.xy * t, d.z * t); vec2 q = p.xy / (1. + p.z) * .5 + .5, cell = vec2(mod(id, 4.), floor(id / 4.)), uv = (cell + clamp(vec2(q.x, 1. - q.y), .012, .988)) / 4.; vec3 c = textureLod(uRooms, uv, 0.).rgb; return c * c * 2.3; }
`;
export const THING_FS = FOREST + BARKS + ROOM + /* glsl */`
in vec3 vP, vN, vC; in vec2 vKey, vF; in vec4 vR; flat in float vSeed; in float vM, vA, vUp, vH; out vec4 o; uniform float uSignal, uRoof;
void main() {
  if (uMir > .5 && vH < 0.) discard; int m = int(vM + .5); vec2 vK = clamp(vKey, -1., 1.); vec3 V = uCam - vP; float D = length(V); V /= D; vec3 N = normalize(vN + 1e-5); bool leaf = m == 3 || m == 4 || m == 12 || m == 16;
  vec4 nf = uFine > .5 || D < 40. ? texture(uNoise, vF * .55 + vSeed * 3.) : vec4(.5); float gloss = .25, soft = 0., thin = 0., night = 1. - .75 * uDawn; vec3 alb = vec3(.2), g = vec3(0.);
  if (m == 0 || m == 21) { float h; alb = barkColour(vF + vSeed * 7., vP, N.y * .3 + (vK.y > .0 ? .06 : 0.), smoothstep(7., 0., vR.z) * .16 + (vSeed - .5) * .12, D, h) * (m == 21 ? vec3(1.05, .95, .85) : vec3(1.)) * mix(.55, 1., smoothstep(1., -.4, vK.y)); vec3 T = normalize(vec3(-N.z, 0., N.x) + 1e-5); N = normalize(N + T * (h - .5) * .9 * exp(-D * .03)); gloss = .35; }        // bark, roots
  else if (m == 1) { alb = vec3(.150, .098, .056) * (.55 + .9 * texture(uNoise, vF * vec2(.9, .07) + vSeed).r); gloss = .5; }                                                                             // sawn wood
  else if (m == 2) { alb = vec3(.066, .044, .028) * (.55 + .9 * texture(uNoise, vF * vec2(.7, .06) + vSeed).r); alb = mix(alb, vec3(.028, .052, .014), smoothstep(.58, .74, nf.r) * .6); gloss = .4; }                                    // dark timber
  else if (m == 3) {                                                                                   // broad leaves: a pale rib, veins that run to the edge, waxy
    float tip = abs(vK.x), rib = smoothstep(.10, .0, abs(vK.y)) * smoothstep(.05, .3, tip), vein = smoothstep(.75, 1., abs(sin((tip * 11. - abs(vK.y) * 2.6) * 3.14159))) * exp(-D * .09); vec3 c = mix(vec3(.026, .070, .014), vec3(.070, .150, .020), fract(vSeed * 7.3)); c = mix(c, vec3(.120, .150, .018), smoothstep(.78, .95, fract(vSeed * 13.7)) * .7); alb = c * (.50 + .75 * tip) * (.75 + .5 * nf.r) * (1. + .5 * rib + .28 * vein);
    if (vKey.x < -.01) { vec2 k = vec2(vF.x, vF.y * 1.5) * .62 + vSeed * 9., f2 = fract(k) - .5; float r1 = h21(floor(k)), r2 = h21(floor(k) + 7.); alb = c * (.34 + .85 * tip) * (.45 + 1.0 * r1 * smoothstep(.62, .20, length(f2 + (vec2(r1, r2) - .5) * .5))); }                        // a crown far away: one body, its leaves are painted on
    if (tip < .12) { vec2 k = vF * 1.25 + vSeed * 9.; vec2 id = floor(k); float r1 = h21(id), r2 = h21(id + 7.); vec2 f2 = fract(k) - .5 - .3 * (vec2(r1, r2) - .5); float an = r1 * 6.28, l2 = dot(f2, vec2(cos(an), sin(an))), w2 = dot(f2, vec2(-sin(an), cos(an))); alb = c * (.16 + (.30 + .55 * r2) * smoothstep(.10, .0, abs(w2) * 1.6 + l2 * l2 * 1.5 - .16)) * exp(-0. * D); }                                                                              // the dark heart of a cushion
    thin = tip < .12 ? 0. : .25 + .75 * tip; soft = .5; gloss = .55 * smoothstep(.1, .3, tip); }
  else if (m == 4) { float tip = vK.x; vec3 c = mix(vec3(.030, .078, .016), vec3(.085, .150, .022), fract(vSeed * 5.1)); alb = c * (.42 + .85 * tip) * (.8 + .4 * nf.r); thin = tip; soft = .55; gloss = .6; }
  else if (m == 5) { float st = texture(uNoise, vec2(vK.x * 11. + vSeed, vK.y * .55)).r, ly = fract(vK.y * 2.5 + .5); alb = mix(vec3(.070, .054, .032), vec3(.200, .160, .095), st) * (.55 + .6 * ly); alb = mix(alb, vec3(.040, .070, .020), smoothstep(.55, .75, nf.r) * .7); soft = .3; gloss = .1; }                                                    // palm thatch
  else if (m == 7) { vec2 t = normalize(vec2(-N.z, N.x)); vec3 r = vec3(dot(-V.xz, t), -V.y, max(dot(V, N), .06)); float id = 5. + 3. * step(.5, h21(floor(vF * .3) + vSeed)) + floor(h21(floor(vF * .4) + vSeed * 77.) * 3.); vec2 k = vK * .5 + .5; float bars = max(smoothstep(.44, .48, abs(fract(k.x * 2.) - .5)), smoothstep(.455, .49, abs(fract(k.y * 2.) - .5))); g = roomAt(id, vK, r, vec2(.7, .85)) * vec3(1.35, .92, .55) * 1.25 * night * (1. - .85 * bars); alb = vec3(.03); }                                                                     // a lit room behind a window without glass
  else if (m == 8) { float fl = .90 + .10 * sin(uTime * 6.3 + vSeed * 60.) * sin(uTime * 3.7 + vSeed * 90.); g = mix(vec3(3.6, 1.55, .38), vec3(5.2, 2.9, 1.0), sat(dot(N, V))) * fl * (1. - .55 * uDawn); alb = vec3(.2); }                                    // storm lantern
  else if (m == 9) { float k = floor(vK.x * 4. + .5), on = uSignal > 3.5 ? 1. : step(k, uSignal - .5); vec3 c = uSignal > 3.5 ? vec3(.40, 3.6, .9) : vec3(4.6, .62, .10); g = mix(vec3(.09, .05, .02), c * (.55 + .55 * sat(dot(N, V))), on); alb = vec3(.25, .18, .1); gloss = 1.5; }                                                              // the start lights
  else if (m == 10) { vec4 q = texture(uNoise, vP.xz * .21 + vP.y * .13); alb = mix(vec3(.055, .057, .054), vec3(.155, .150, .135), smoothstep(.25, .75, q.r)) * (.65 + .6 * nf.r); alb = mix(alb, mix(vec3(.020, .048, .010), vec3(.062, .110, .020), nf.g), smoothstep(.42, .60, q.g * .5 + N.y * .42)); gloss = .6; }
  else if (m == 11 || m == 19) { float up2 = sat(N.y * .5 + .5), nv = sat(dot(N, V)), puls = (.80 + .20 * sin(uTime * 1.3 + vSeed * 40.)) * mix(1., (.12 + .88 * vK.x * vK.x) * (.72 + .28 * sin(vK.y * 46.)), step(.001, abs(vK.x) + abs(vK.y))); g = .8 * mix(vec3(.05, .90, .66), vec3(.30, 1.6, .80), 1. - up2) * (.10 + .75 * (1. - up2) * (1. - up2) + .30 * (1. - nv) * (1. - nv)) * puls * night * (m == 19 ? .55 : 1.); alb = vec3(.16, .20, .18); thin = .5; soft = .5; if (vKey.x > .001) { float top_ = smoothstep(.15, .5, N.y), rim = smoothstep(.72, 1., vK.x); alb = mix(alb, mix(vec3(.060, .034, .018), vec3(.26, .18, .10), .5 + .5 * sin(vK.x * 26.)), top_); g *= mix(.55, .06 + .9 * rim, top_); } }                                                                         // fungus that glows, brightest from below
  else if (m == 12) { alb = vC * (.55 + .6 * vK.x); alb = mix(alb, vec3(.85, .80, .35), smoothstep(.45, .3, vK.x) * .6); thin = .9; soft = .6; gloss = .4; g = vC * (.05 + .35 * smoothstep(.6, 1., vK.x) * step(vR.z, .9)) * night; }                                                                                    // orchids
  else if (m == 13) { float a = abs(fract(vK.x * 1.5 - abs(vK.y) * .55) - .5), on = smoothstep(.19, .23, a); vec3 h = heads(vP, vec3(0., 1., 0.), 1.); alb = mix(vec3(.030, .020, .012), vec3(.85, .62, .12), on) * (.75 + .5 * texture(uNoise, vF * vec2(.2, 1.6)).r); g = vec3(1.9, 1.15, .20) * on * (.45 + 1.4 * min(dot(h, vec3(.33)), .9)) * mix(1., .6, uDawn); }                                                          // arrows painted on planks; the paint throws the head lamps back
  else if (m == 14) alb = vec3(.20, .155, .090) * (.6 + .7 * texture(uNoise, vF * vec2(3., 1.2)).r);
  else if (m == 15) { alb = vec3(.040, .042, .046); gloss = 1.2; }
  else if (m == 16) { alb = vC * (.7 + .5 * step(.5, fract(vF.y * 1.6))); thin = .8; soft = .6; gloss = .1; }
  else if (m == 17) { alb = vec3(.070, .064, .028) * (.6 + .8 * nf.r); alb = mix(alb, vec3(.040, .080, .018), smoothstep(.45, .65, nf.g) * .8); }
  else if (m == 18) { float ring = smoothstep(.06, .0, abs(fract(vF.y / .52 + vSeed) - .5) * .52); alb = mix(vec3(.170, .150, .062), vec3(.100, .125, .040), fract(vSeed * 9.)) * (.65 + .5 * nf.r) * (1. - .5 * ring); gloss = 1.1; }                                                                                  // bamboo
  else if (m == 20) { float bands = texture(uNoise, vec2(vF.x * .3, vF.y * .9 + vSeed * 9.)).r; alb = mix(vec3(.150, .142, .118), vec3(.300, .290, .250), bands) * (.6 + .5 * nf.r); alb = mix(alb, vec3(.040, .075, .020), smoothstep(.55, .74, nf.g + smoothstep(9., 0., vR.z) * .15) * .8); }                                           // pale smooth trunks
  if (!gl_FrontFacing && leaf) N = -N;
  float sunny = leaves(vP, vR.x), ndl = dot(N, uRay), deep_ = 1.; if (vR.z < -8. && vR.x > ${glf(AT.lip)} && vR.x < ${glf(AT.land + 6)}) { float dp = -vR.z - 8.; sunny *= mix(1., step(${glf(AT.river)}, vR.x) * smoothstep(25., 15., dp - vR.y * .11), smoothstep(0., 4., dp)); deep_ = mix(1., .34, smoothstep(4., 48., dp)); }      // what grows on the walls of the gorge
  float wetK = sat(uHaze.x * 260.) * (1. - uDawn * .6); vec3 st = vR.w > .01 && abs(vR.y) < 30. && vR.z < 34. ? groundAt(vR.x, clamp(vR.y, -17., 17.)) * exp(-max(vR.z, 0.) / 10.) * min(vR.w, 1.) * smoothstep(30., 12., abs(vR.y)) * 1.7 : vec3(0.), hd = uHeadP[0].w > .01 && (uFine > .5 || D < 60.) ? heads(vP, N, .3 + soft * .5) : vec3(0.);
  vec3 L = uAmb * deep_ * (.34 + .66 * (N.y * .5 + .5)) * vA + uSunF * sat((ndl + soft * .5) / (1. + soft * .5)) * sunny * (.35 + .65 * vA) + flies(vP, vR.x) * (.4 + .6 * vA) + st * (.75 - .30 * N.y) * vA + hd * (.40 + .60 * vA);
  if (thin > 0.) L += (uSunF * sat(.25 - ndl) * sunny * vec3(1.15, 1.40, .42) * .92 + (uFine > .5 ? uSunF * pow(sat(dot(-V, uRay)), 5.) * vec3(1.2, 1.5, .3) * (.25 + .75 * sunny) : vec3(0.)) + (st * sat(.4 + .6 * N.y) + (D < 45. && uFine > .5 ? heads(vP, -N, .2) * .45 : vec3(0.))) * vec3(.9, 1.3, .4)) * thin * (.4 + .6 * vA);                       // light that comes through a leaf is green gold
  vec3 R = reflect(-V, N); float F = .03 + .5 * pow(1. - sat(dot(N, V)), 5.); g += ((uFine > 1.5 || uOpen > .5 ? skyBase(vec3(R.x, abs(R.y), R.z)) * (.35 + .65 * uOpen) : uAmb * .30) + st * .8 + hd * .35) * F * vA * gloss * (.28 + 1.7 * wetK);
  vec3 c = flash(deep_ < .999 ? mix(alb * L + g, mist8(alb * L, g, vP), mix(.14, .40, sat(deep_ * 1.5 - .5))) : mist8(alb * L, g, vP), alb, N, D); if (m == 0 || m == 20 || m == 21) c = mix(c, uHazeA * .72 + uAmb * .05 + uBolt * vec3(.16, .27, .32) * 1.7, smoothstep(15., 29., vR.z) * smoothstep(20., 90., D) * uRoof);      // trunks go up into the mist below the leaves, nobody sees where they end
  o = vec4(sane(c), uMir > .5 ? vH : 1.);
}`;
/* The same leaves on `low` (old phones): all light is reckoned at the corners, the picture itself only lays the pattern of the leaf on it. A leaf is small, one hardly sees it; it saves a third of a millisecond. For kinds made of leaves and a little wood (LEAFY), and with WOOD for the trunks (WOODY): bark in two layers, without the relief */
export const LEAFY = new Set(['palm', 'fernt', 'banana', 'ear', 'fern', 'bush', 'tuft', 'reed', 'clump', 'crown', 'canopy', 'dome', 'emerg', 'vines', 'drape', 'orchid']), WOODY = new Set(['titan', 'giant', 'fig', 'slim', 'log']);
export const LEAF_VS = FOREST + 'uniform float uRoof; out vec3 vL, vI, vC; out vec2 vB; vec3 vP, vN;\n#ifdef WOOD\nout vec3 vSun; out vec4 vAt;\n#endif\n vec4 vR;\n' + THING_VS.replace('out vec3 vP, vN, vC; out vec2 vKey, vF; out vec4 vR; flat out float vSeed; out float vM, vA, vUp;', 'out vec2 vKey, vF; flat out float vSeed; out float vM;').replace('vA = aAO; ', '').replace('vC = iC.rgb; ', '').replace(' vUp = p.y;', '').replace('gl_Position = lay(w, iB.w);\n}', /* glsl */`gl_Position = lay(w, iB.w);
  vec3 V = uCam - w, N = vN; float D = length(V); V /= D; bool leaf = m == 3 || m == 4 || m == 12; if (leaf && dot(N, V) < 0.) N = -N; float vA = aAO, tip = min(abs(aKey.x), 1.), soft = leaf ? .5 : 0., thin = m == 3 ? smoothstep(.08, .2, tip) * (.25 + .75 * tip) : m == 4 ? tip : m == 12 ? .9 : 0., gloss = m == 3 ? .55 * smoothstep(.1, .3, tip) : m == 4 ? .6 : m == 12 ? .4 : m == 18 ? 1.1 : m == 0 || m == 21 ? .35 : .25;
  vB = vec2(m == 20 ? smoothstep(9., 0., vR.z) * .15 : N.y * .3 + (aKey.y > 0. ? .06 : 0.) + smoothstep(7., 0., vR.z) * .16 + (iC.a - .5) * .12, exp(-D * .012));                    // where moss sits, how clear the cracks are
  vC = m == 3 ? mix(mix(vec3(.026, .070, .014), vec3(.070, .150, .020), fract(iC.a * 7.3)), vec3(.120, .150, .018), smoothstep(.78, .95, fract(iC.a * 13.7)) * .7) : m == 4 ? mix(vec3(.030, .078, .016), vec3(.085, .150, .022), fract(iC.a * 5.1)) : m == 12 ? iC.rgb : m == 17 ? vec3(.070, .064, .028) : m == 18 ? mix(vec3(.170, .150, .062), vec3(.100, .125, .040), fract(iC.a * 9.)) * .8 : m == 20 ? vec3(.200, .190, .160) : vec3(.112, .088, .064);
  float sunny = leaves(w, vR.x), ndl = dot(N, uRay), deep_ = 1.; if (vR.z < -8. && vR.x > ${glf(AT.lip)} && vR.x < ${glf(AT.land + 6)}) { float dp = -vR.z - 8.; sunny *= mix(1., step(${glf(AT.river)}, vR.x) * smoothstep(25., 15., dp - vR.y * .11), smoothstep(0., 4., dp)); deep_ = mix(1., .34, smoothstep(4., 48., dp)); }
  vec3 st = vR.w > .01 && abs(vR.y) < 30. && vR.z < 34. ? groundAt(vR.x, clamp(vR.y, -17., 17.)) * exp(-max(vR.z, 0.) / 10.) * min(vR.w, 1.) * smoothstep(30., 12., abs(vR.y)) * 1.7 : vec3(0.), hd = uHeadP[0].w > .01 && D < 60. ? heads(w, N, .3 + soft * .5) : vec3(0.), hz = uHazeA * .72 + uAmb * .05 + uBolt * vec3(.16, .27, .32) * 1.7;
  vec3 L = uAmb * deep_ * (.34 + .66 * (N.y * .5 + .5)) * vA + uSunF * sat((ndl + soft * .5) / (1. + soft * .5)) * sunny * (.35 + .65 * vA) + flies(w, vR.x) * (.4 + .6 * vA) + st * (.75 - .30 * N.y) * vA + hd * (.40 + .60 * vA) + (uSunF * sat(.25 - ndl) * sunny * vec3(1.15, 1.40, .42) * .92 + st * sat(.4 + .6 * N.y) * vec3(.9, 1.3, .4)) * thin * (.4 + .6 * vA);
  vec3 R = reflect(-V, N), g = ((uOpen > .5 ? skyBase(vec3(R.x, abs(R.y), R.z)) * (.35 + .65 * uOpen) : uAmb * .30) + st * .8 + hd * .35) * (.03 + .5 * pow(1. - sat(dot(N, V)), 5.)) * vA * gloss * (.28 + 1.7 * sat(uHaze.x * 260.) * (1. - uDawn * .6)); if (m == 12) g += iC.rgb * (.05 + .35 * smoothstep(.6, 1., aKey.x) * step(vR.z, .9)) * (1. - .75 * uDawn);
  // what the air takes away and what it adds, the lightning, the trunks that end in the mist: vL is all that falls on a leaf and arrives at the eye, vI what lies before it
  float k0 = deep_ < .999 ? mix(.14, .40, sat(deep_ * 1.5 - .5)) : 1.; vec3 one = mist8(vec3(1.), vec3(0.), w), air = mist8(vec3(0.), vec3(0.), w), X = mix(vec3(1.), one - air, k0); vL = L * X + uBolt * vec3(.62, .84, 1.) * (1.2 + 1.6 * sat(N.y)) * 2.2; vI = g * X + air * k0 + uBolt * vec3(.16, .27, .32) * (1. - exp(-D * .016)) * 2.2;

#ifdef WOOD
  vL -= uSunF * sat(ndl) * sunny * (.35 + .65 * vA) * X; vSun = uSunF * sat(ndl) * deep_ * (.35 + .65 * vA) * X; vAt = vec4(w, vR.x);                                              // a trunk is tall: its spots of sun are looked up in every pixel
#endif
  if (!leaf && m != 17 && m != 18) { float up = sat(smoothstep(15., 29., vR.z) * smoothstep(20., 90., D) * uRoof); vL *= 1. - up; vI = mix(vI, hz, up);
#ifdef WOOD
    vSun *= 1. - up;
#endif
  }
}`);
export const LEAF_FS = FOREST + /* glsl */`
in vec3 vL, vI, vC; in vec2 vKey, vF, vB; flat in float vSeed; in float vM; out vec4 o;
#ifdef WOOD
in vec3 vSun; in vec4 vAt;
void main() {
  int m = int(vM + .5); vec2 q = vF + vSeed * 7.; vec3 alb;
  if (m == 20) { float bands = texture(uNoise, vec2(vF.x * .3, vF.y * .9 + vSeed * 9.)).r, n = texture(uNoise, vF * .55 + vSeed * 3.).g; alb = mix(mix(vec3(.150, .142, .118), vec3(.300, .290, .250), bands) * .85, vec3(.040, .075, .020), smoothstep(.55, .74, n + vB.x) * .8); }
  else { float a = texture(uNoise, q / vec2(1.7, 9.)).r, h = a * .5 + .25; vec4 b = texture(uNoise, q / vec2(5.2, 7.7) + .2); alb = mix(vec3(.062, .046, .034), vec3(.165, .130, .098), h) * (1. - .72 * smoothstep(.11, .02, abs(a - .5)) * vB.y); alb = mix(alb, vec3(.180, .176, .149), smoothstep(.60, .74, b.g * .7 + .175) * .55); alb = mix(alb, vec3(.040, .078, .015), smoothstep(.40, .66, b.r * .62 + vB.x) * .92) * (m == 21 ? vec3(1.05, .95, .85) : vec3(1.)) * mix(.55, 1., smoothstep(1., -.4, clamp(vKey.y, -1., 1.))); }
  o = vec4(sane(alb * (vL + vSun * leaves(vAt.xyz, vAt.w)) + vI), 1.);
}
#else
void main() {
  int m = int(vM + .5); vec2 vK = clamp(vKey, -1., 1.); float tip = abs(vK.x); vec3 alb = vC; bool leaf = m == 3 || m == 4 || m == 12;
  if (m == 3) {
    if (tip < .12) { vec2 k = vF * 1.25 + vSeed * 9., id = floor(k); float r1 = h21(id), r2 = h21(id + 7.); vec2 f = fract(k) - .5 - .3 * (vec2(r1, r2) - .5); alb *= .16 + (.30 + .55 * r2) * smoothstep(.10, .0, abs(f.x + f.y * (r1 * 4. - 2.)) * .8 + dot(f, f) * 1.5 - .16); }
    else if (vKey.x < -.01) { vec2 k = vec2(vF.x, vF.y * 1.5) * .62 + vSeed * 9., id = floor(k); float r1 = h21(id), r2 = h21(id + 7.); alb *= (.34 + .85 * tip) * (.45 + r1 * smoothstep(.62, .20, length(fract(k) - .5 + (vec2(r1, r2) - .5) * .5))); }
    else alb *= (.50 + .75 * tip) * (1. + .5 * smoothstep(.10, .0, abs(vK.y)) * smoothstep(.05, .3, tip)); }
  else if (m == 4) alb *= .42 + .85 * tip;
  else if (m == 12) alb = mix(alb * (.55 + .6 * vK.x), vec3(.85, .80, .35), smoothstep(.45, .3, vK.x) * .6);
  else { vec4 a = texture(uNoise, vF / vec2(1.7, 7.) + vSeed * 7.); alb = mix(alb * (.40 + 1.1 * a.r), vec3(.040, .078, .016), m == 18 ? 0. : smoothstep(.42, .66, a.g) * .7); }
  /*moon*/ o = vec4(sane(alb * vL + vI), 1.);
}
#endif`;
/* A soft light around a lamp. */
export const GLOW_VS = /* glsl */`in vec4 iA, iB, iC, iD; out vec2 vQ; out vec3 vC; void main() { vec3 p = iA.xyz; if (uMir > .5) p.y = 2. * iB.w - p.y; vec4 v = viewMatrix * vec4(p, 1.); float D = length(v.xyz); vQ = position.xy; vC = iC.rgb * smoothstep(1.5, 9., D) * exp(-D * (.0020 + uHaze.x * .35)) * (1. - .8 * uDawn); v.xy += position.xy * iB.x * (1. + D * .0025); v.xyz *= 1. - .5 / max(D, 1.); gl_Position = projectionMatrix * v; if (uMir > .5) gl_Position.y = -gl_Position.y; vH = 1.; }`;
export const GLOW_FS = 'in vec2 vQ; in vec3 vC; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; float k = 1. - r; o = vec4(vC * k * k * (.25 + .75 * k * k), 0.); }';

/* ------------------------------------------------------------------ water that lies: the river of the village, the ford, the river in the gorge. aS: metre, lat, height of the water */
export const WATER_VS = /* glsl */`in vec3 aS; out vec3 vP, vS; void main() { vP = position; vS = aS; vH = 1.; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`;
export const WATER_FS = FOREST + /* glsl */`
in vec3 vP, vS; in float vH; out vec4 o; uniform vec4 uFlow;                       // uFlow: direction of the current, its speed, rain
void main() {
  vec3 V = uCam - vP; float D = length(V); V /= D; vec2 q = vec2(dot(vP.xz, uFlow.xy), dot(vP.xz, vec2(-uFlow.y, uFlow.x))), f = vec2(uTime * uFlow.z, 0.); vec4 a = texture(uNoise, (q - f) / vec2(9., 5.)), b = texture(uNoise, (q - f * 1.6) / vec2(2.9, 1.7) + .3); vec2 n = ((a.ba - .5) * .55 * exp(-D * .010) + (b.ba - .5) * .45 * exp(-D * .035)) * .50; vec3 N = normalize(vec3(n.x, 1., n.y)), R = reflect(-V, N); R.y = abs(R.y);
  float F = .03 + .97 * pow(1. - sat(dot(N, V)), 5.), foam = smoothstep(.50, .78, texture(uNoise, (q - f * 1.3) / vec2(31., 6.5) + a.ba * .12).r * .62 + a.r * mix(.20, .42, exp(-D * .02))) * uFlow.z * .17; vec3 bank = groundAt(vS.x, clamp(vS.y, -17., 17.)), up = mix(uHazeA * .8 + uAmb * .10, skyBase(R), uOpen * smoothstep(.0, .25, R.y)); float k = (vS.x - uCourse.x) * uCourse.z; vec3 lamp = wallTap(vS.x + R.z * 3., .10 + R.y * .5, vS.y > 0. ? 1. : 0.) * smoothstep(40., 14., abs(vS.y));
  vec3 deep = mix(vec3(.010, .022, .018), vec3(.050, .042, .020), .5) * (uAmb * 1.2 + uSunF * .25 * leaves(vP, vS.x) + bank * .5 + heads(vP, vec3(0., 1., 0.), .5) * .6), c = deep + (up * mix(.62, 1., uOpen) + lamp * .8 + bank * .25) * F + uSunF * pow(max(dot(R, uRay), 0.), 90.) * 1.6 * leaves(vP, vS.x) + (uAmb + uSunF * .3 + bank * .3) * foam * .8 + flies(vP, vS.x) * F * .8;
  if (uFlow.w > 1.5) {                                                     // the river in the gorge: deep green between long tongues of white water, foam behind every rock
    float mid = abs(vS.x - ${glf(AT.river)} - 11. * sin(vS.y / 52. + .4)), sway = (texture(uNoise, q / 41.).r - .5) * 9., w1 = texture(uNoise, vec2((q.x - f.x * 3.2) / 30., (q.y + sway) / 5.2)).r, w2 = texture(uNoise, vec2((q.x - f.x * 5.2) / 11., (q.y + sway * .7) / 1.9) + .3).r, w3 = texture(uNoise, vec2((q.x - f.x * 7.) / 4.3, q.y / .8) + .7).r, run = texture(uNoise, vec2(q.x / 47., (q.y + sway) / 15.)).r, white = smoothstep(.44, .72, w1 * .44 + w2 * .32 + w3 * .16 + (run - .5) * .75 + smoothstep(15., 27., mid) * .12); vec3 deep2 = mix(vec3(.006, .030, .028), vec3(.020, .070, .058), w1);
    c = deep2 * (uAmb * 1.5) + (uAmb * .45 + uSkyHor * .06) * F * .35 + vec3(.80, .92, .90) * (uAmb * .62 + uSunF * .015) * white; c = mix(c, mist8(c, vec3(0.), vP), .45); o = vec4(sane(c), 1.); return; }
  o = vec4(sane(mist8(c, vec3(0.), vP)), 1.);
}`;

/* ------------------------------------------------------------------ water that falls. aF: metres along the brow, metres down, height of the pool */
export const FALL_VS = /* glsl */`in vec3 aF; out vec3 vP, vF; void main() { vP = position; vF = aF; gl_Position = lay(position, aF.z); }`;
export const FALL_FS = FOREST + /* glsl */`
in vec3 vP, vF; in float vH; out vec4 o; uniform vec2 uWide;                       // uWide: metres from its middle to its edge, height
void main() {
  if (uMir > .5) discard; vec3 V = uCam - vP; float D = length(V); V /= D; float u = vF.x, v = vF.y, t = uTime, edge = 1. - abs(u) / uWide.x, low = smoothstep(uWide.y * .5, uWide.y, v);
  float n0 = texture(uNoise, vec2(u / 13., .5)).r, ropes = texture(uNoise, vec2(u / 4.6 + sin(v * .07 + u) * .03, v / 240. - t * .05)).r, w1 = texture(uNoise, vec2(u / 5.2, v / 34. - t * .55)).r, w2 = texture(uNoise, vec2(u / 1.7, v / 15. - t * 1.05)).r, w3 = texture(uNoise, vec2(u / .62, v / 6.5 - t * 1.9)).r;
  float strands = smoothstep(.10, .50, edge * 1.1 + (n0 - .5) * .9 + (ropes - .5) * .9), body = w1 * .40 + w2 * .34 + w3 * .30 + (ropes - .5) * .5, a = smoothstep(.29, .54, body + (strands - .5) * .6 + low * .06) * smoothstep(0., .3, strands); float white = smoothstep(.40, .86, body + low * .16), back = pow(sat(dot(-V, uRay)), 2.);
  vec3 L = uAmb * 1.1 + uSunF * (.30 + .9 * back) + heads(vP, V, 1.) * .8, c = L * mix(vec3(.10, .19, .20), vec3(1.02, 1.06, 1.02), white * white * .75 + white * .25); if (uWide.y > 30.) { float day = smoothstep(26., 16., v); c *= mix(.42, 1., day); c = mix(c, mist8(c, vec3(0.), vP), .45); } else c = mist8(c, vec3(0.), vP); o = vec4(sane(c) * a, a);
}`;

/* ------------------------------------------------------------------ the sea of crowns: a fan of triangles around the camera, lifted by a baked tile (crowns.webp: r height, g light of the low sun, b open sky) */
export const SEA = { tile: 520, high: 17 };
export const SEA_AT = /* glsl */`
uniform sampler2D uSea; uniform vec4 uAxis; uniform vec2 uHeart; uniform float uSeaY;                    // uAxis: a point and the direction of the last straight. uSeaY: height of the roof of the forest
vec2 seaW(vec2 w) { w += uWrap.yz; return vec2(dot(w, uSunXZ), dot(w, vec2(-uSunXZ.y, uSunXZ.x))); }
float hills(vec2 q) { return (textureLod(uNoise, q / 2600., 3.).r - .5) * 70. + (textureLod(uNoise, q / 900. + .3, 2.).r - .5) * 26.; }
float seaTop(vec2 w, float lod) { vec2 q = seaW(w), r = w + uWrap.yz - uAxis.xy; float off = abs(dot(r, vec2(uAxis.w, -uAxis.z))), k = smoothstep(20., 420., off); return uSeaY - 34. * smoothstep(150., 78., distance(w + uWrap.yz, uHeart)) + hills(q) * k + (textureLod(uSea, q / ${glf(SEA.tile)}, lod).r - .5) * ${glf(SEA.high)} * (.75 + .5 * k) - 5.5 * smoothstep(34., 10., off); }
`;
export const SEA_VS = SEA_AT + /* glsl */`
uniform vec2 uFan; out vec3 vP; void main() { float r = position.y, c = cos(position.x), s = sin(position.x); vec2 d = vec2(uFan.x * c - uFan.y * s, uFan.y * c + uFan.x * s), w = uCam.xz + d * r; vP = vec3(w.x, mix(seaTop(w, clamp(log2(r / 130.), 0., 6.)), uCam.y - 14., smoothstep(4200., 8800., r)), w.y); vH = 1.; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
export const SEA_FS = FOREST + SEA_AT + /* glsl */`
in vec3 vP; in float vH; out vec4 o;
void main() {
  vec3 T = uCam - vP; float D = length(T); T /= D; vec2 q = seaW(vP.xz), u = q / ${glf(SEA.tile)}; vec4 a = texture(uSea, u), b = texture(uSea, u * 3.7 + .21), n = texture(uNoise, q / 210.), l = texture(uNoise, q / 3.1); float near = exp(-D * .006), hi = a.r;
  vec3 leaf = mix(vec3(.014, .046, .012), vec3(.060, .115, .018), n.r); leaf = mix(leaf, vec3(.125, .125, .020), smoothstep(.60, .76, texture(uNoise, q / 47. + .4).r) * .75); leaf = mix(leaf, vec3(.170, .060, .014), smoothstep(.755, .80, texture(uNoise, q / 33. + .7).r) * .8); leaf *= .55 + .9 * mix(.5, b.r * .6 + l.r * .5, near);
  float lit = a.g * mix(1., .45 + 1.1 * b.g, near), open_ = a.b, fwd = pow(max(dot(-T, vec3(uSunXZ.x, 0., uSunXZ.y)), 0.), 4.);
  vec3 L = uAmb * (.10 + .90 * open_) * .9 + uSunF * lit * (.42 + .75 * fwd) * vec3(1., 1.05, .7); vec3 c = leaf * L + uSunF * lit * lit * fwd * vec3(.050, .062, .008) * 1.3 + uSunF * smoothstep(.62, .95, hi) * fwd * .016;
  // mist lies between the crowns and in the hollows of the land, and drifts
  float low = smoothstep(.62, .20, hi), lay_ = smoothstep(.42, .72, texture(uNoise, q / 700. + uTime * .0014).r * .7 + texture(uNoise, q / 170. - uTime * .003).r * .35), mist = low * (.18 + .82 * lay_) * smoothstep(20., 160., D) * .85; vec3 milk = uHazeA * 1.05 + uSunF * (.035 + .20 * fwd) + uAmb * .18; c = mix(c, milk, mist);
  o = vec4(sane(mist8(c, vec3(0.), vP)), 1.);
}`;

/* ------------------------------------------------------------------ mist: soft cards that turn, drift and take the light of where they are. iA place, size. iB colour, how thick. iC turn, floor below, noise place */
export const MIST_VS = FOREST + /* glsl */`in vec4 iA, iB, iC; out vec2 vQ, vS; out vec4 vC; out float vY; void main() {
  vec3 p = iA.xyz; p.xz += vec2(sin(uTime * .13 + iC.x * 3.), cos(uTime * .11 + iC.x * 5.)) * iA.w * .25; vec4 v = viewMatrix * vec4(p, 1.); float D = -v.z, a = iC.x + uTime * .03 * sin(iC.x * 9.), c = cos(a), s = sin(a); vec2 q = position.xy * iA.w * vec2(1.35, .7); vQ = mat2(c, s, -s, c) * position.xy; v.xy += q; vY = (p.y + q.y - iC.y) / max(iA.w * .35, .1); vS = iC.zz + vec2(uTime * .008, uTime * -.012);
  vC = iB; vec3 r = p - uHeadP[0].xyz; float f = max(dot(r, uHeadD[0].xyz), 0.); vec3 off = r - uHeadD[0].xyz * f; vC.rgb += vec3(1., .95, .85) * uHeadP[0].w * smoothstep(2., 20., f) * exp(-f * .022) * exp(-dot(off, off) / (30. + f * f * .10 + iA.w * iA.w)) * .34; vC.a *= smoothstep(iA.w * .30, iA.w * 1.5 + 3., D) * exp(-D * .0022); gl_Position = projectionMatrix * v; vH = 1.; }`;
export const MIST_FS = /* glsl */`in vec2 vQ, vS; in vec4 vC; in float vY; out vec4 o;
void main() { float r = length(vQ); if (r > 1.) discard; vec4 n = texture(uNoise, vQ * .14 + vS), m = uFine > .5 ? texture(uNoise, vQ * .37 - vS * 1.7) : n; float d = n.r * .7 + m.r * .3, a = (1. - r) * smoothstep(1., .55, r) * smoothstep(.18, .78, d + (1. - r) * .30); a = 1. - exp(-a * vC.a * smoothstep(.0, 1., vY) * 1.7); o = vec4(sane(vC.rgb * (.74 + .55 * d)) * a, a); }`;

/* ------------------------------------------------------------------ sun that comes through a hole in the leaves: a long pale body, turned to the eye. iA foot, length. iB width, strength, seed, - */
export const SHAFT_VS = FOREST + /* glsl */`in vec4 iA, iB; out vec2 vQ; out float vK; flat out float vMn; void main() { vMn = iB.w;
  vec3 up = uRay, a = iA.xyz, V = normalize(uCam - (a + up * iA.w * .4)), sd = normalize(cross(up, V)); float w = iB.x * (1. + .35 * position.y); vec3 p = a + up * iA.w * (position.y * .5 + .5) + sd * position.x * w; vQ = vec2(position.x, position.y * .5 + .5); float D = distance(uCam, a + up * 4.); vK = iB.y * (.72 + .28 * sin(uTime * (.4 + iB.z * .5) + iB.z * 40.)) * smoothstep(5., 26., D) * exp(-D * .0062) * (.45 + 1.1 * pow(sat(dot(-V, up) * .5 + .5), 2.)); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); vH = 1.; }`;
export const SHAFT_FS = SUNF + /* glsl */`in vec2 vQ; in float vK; flat in float vMn; out vec4 o; void main() { float x = 1. - abs(vQ.x), s = texture(uNoise, vec2(vQ.x * .35 + vK, vQ.y * .10 + uTime * .010)).r; float a = x * x * (3. - 2. * x) * smoothstep(0., .22, vQ.y) * smoothstep(1., .40, vQ.y) * (.25 + 1.2 * smoothstep(.3, .7, s)) * vK; o = vec4(mix(uSunF * vec3(1., 1.02, .72), (uHazeA * 1.6 + uAmb * .6) * vec3(.8, 1., 1.), vMn) * a, 0.); }`;
/* head lamps as bodies of light in rain and mist */
export const BEAM_VS = FOREST + /* glsl */`in vec4 iA; out vec3 vP; out vec2 vQ; out float vK; void main() { int i = int(iA.x + .5); vec4 P = uHeadP[i], Dd = uHeadD[i]; float L = iA.y, f = position.y * L, w = .30 + f * .17; vec3 d = Dd.xyz, r = normalize(vec3(-d.z, 0., d.x)), u = cross(r, d); vec3 p = P.xyz + r * iA.z + d * (f + .1) + (r * position.x + u * position.z * .55) * w; vP = p; vQ = vec2(position.y, 0.); vec3 n = r * position.x + u * position.z, V = normalize(uCam - p); vK = P.w * pow(abs(dot(n, V)), 1.6); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); vH = 1.; }`;
export const BEAM_FS = 'uniform float uThick; in vec3 vP; in vec2 vQ; in float vK; out vec4 o; void main() { float D = length(uCam - vP), n = texture(uNoise, vP.xz / 9. + uTime * .05).r; o = vec4(vec3(1., .94, .82) * max(vK, 0.) * uThick * pow(sat(1. - vQ.x), 1.8) * (.5 + n) * smoothstep(1.5, 7., D) * exp(-D * .006), 0.); }';

/* ------------------------------------------------------------------ fireflies, and eyes that look back from the dark. iA place, seed. iB: kind (0 fly, 1 eyes), metre, size, tint. They keep out of the way of the cars and swirl behind them */
export const FLY_VS = FOREST + /* glsl */`in vec4 iA, iB; out vec2 vQ; out vec3 vC; void main() {
  float k = iA.w, t = uTime; vec3 p = iA.xyz; vQ = position.xy; float size, on;
  if (iB.x < .5) {
    p += vec3(sin(t * (.5 + k) + k * 90.) + .5 * sin(t * 1.7 + k * 50.), .55 * sin(t * (.7 + k * .6) + k * 70.), cos(t * (.45 + k * .8) + k * 30.) + .5 * cos(t * 1.3 + k * 80.)) * .85;
    for (int i = 0; i < ${LAMPS}; i++) { if (uHeadP[i].w < .01) continue; vec3 d = uHeadD[i].xyz, c = uHeadP[i].xyz - d * 2.5, r = p - c; float f = dot(r, d); vec2 s = vec2(-d.z, d.x); float l = dot(r.xz, s), near = exp(-l * l / 9.) * smoothstep(16., 0., f) * smoothstep(-42., -2., f), wake = near * smoothstep(2., -14., f); p.xz += s * sign(l + (k - .5) * .5) * near * (2.6 - .9 * smoothstep(0., -30., f)); p.y += near * (.9 + 1.6 * k) + wake * sin(t * 7. + k * 60.) * .8; p.xz += d.xz * wake * 5. * k; }
    float b = sin(t * (1.1 + k * 1.3) + k * 200.); on = smoothstep(-.35, .75, b) * .95 + .05; size = iB.z; vC = 1.25 * mix(vec3(1.05, 1.75, .22), vec3(1.9, 1.55, .25), iB.w) * on * uFly;
  } else { vec3 h = heads(p, normalize(uCam - p), 1.); float D = distance(p, uCam), blink = smoothstep(.0, .03, abs(fract(t * .17 + k * 7.) - .5) - .012); size = iB.z; on = 1.; vC = mix(vec3(1.9, 1.35, .30), vec3(.75, 1.9, .55), step(.5, iB.w)) * min(dot(h, vec3(.33)) * 5., 1.6) * blink * smoothstep(16., 30., D); }
  vec4 v = viewMatrix * vec4(p, 1.); float D = max(-v.z, .1), px = D * .0021; float s = max(size, px); vC *= min(1., (size * size) / (px * px) + .25) * exp(-D * (uHaze.x * .6 + .004)) * smoothstep(.8, 3., D) * step(.004, on); v.xy += position.xy * s * 3.6; gl_Position = projectionMatrix * v; vH = 1.; }`;
export const FLY_FS = 'in vec2 vQ; in vec3 vC; out vec4 o; void main() { float r = length(vQ); if (r > 1.) discard; float core = smoothstep(.30, .12, r), k = 1. - r; o = vec4(vC * (core * 1.7 + k * k * k * .42), 0.); }';

/* ------------------------------------------------------------------ macaws: a body, two wings that beat, a long tail. iA place, turn. iB size, beat, colour, roll */
export const BIRD_VS = /* glsl */`in vec4 iA, iB; in vec2 aPart; out vec3 vP, vN, vL; flat out float vC; void main() {
  vec3 p = position; float w = aPart.x, a = sin(uTime * 13. * iB.y + iA.x * .3 + iB.z * 19.) * .75 + .16; if (w != 0.) { float x = abs(p.x), c = cos(a), s = sin(a); p.x = w * x * c; p.y += x * s + x * x * .25 * -s; } vL = vec3(position.xy, position.z); float cr = cos(iB.w), sr = sin(iB.w); p.xy = mat2(cr, sr, -sr, cr) * p.xy; p *= iB.x; float c = cos(iA.w), s = sin(iA.w); vec3 n = vec3(0., 1., 0.); vN = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z); vP = vec3(c * p.x - s * p.z, p.y, s * p.x + c * p.z) + iA.xyz; vC = iB.z; vH = 1.; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`;
export const BIRD_FS = FOREST + /* glsl */`in vec3 vP, vN, vL; flat in float vC; in float vH; out vec4 o; void main() {
  vec3 red = vec3(.75, .030, .018), blue = vec3(.020, .16, .72), gold = vec3(.95, .56, .03), green = vec3(.05, .42, .06), c; float x = abs(vL.x); if (vC < .55) c = x < .12 ? red : mix(red, mix(gold, blue, smoothstep(.42, .55, x)), smoothstep(.26, .34, x)); else if (vC < .85) c = x < .12 ? blue : mix(blue, gold, .25 * step(.5, x)); else c = mix(green, vec3(.7, .06, .03), step(.45, x)); if (vL.z > .5) c = mix(c, vC < .55 ? blue : c, .6);
  vec3 V = normalize(uCam - vP); float under = step(V.y, 0.); vec3 L = uAmb * 1.1 + uSunF * (.45 + .5 * pow(sat(dot(-V, uRay)), 2.)); o = vec4(sane(haze(c * L * mix(1., .75, under), vec3(0.), vP)), 1.); }`;
/* blue butterflies: they need nobody to move them */
export const FLIT_VS = /* glsl */`in vec4 iA; out vec2 vQ; out float vK, vS2; void main() { float k = iA.w, t = uTime; vec3 p = position, c = iA.xyz + vec3(sin(t * .6 + k * 60.) * 2.2 + sin(t * 1.7 + k * 9.) * .7, sin(t * 1.1 + k * 40.) * .7 + sin(t * 9. + k * 8.) * .12, cos(t * .5 + k * 80.) * 2.4); float a = abs(sin(t * 9. + k * 50.)) * 1.25, x = abs(p.x), h = t * .4 + k * 30., ch = cos(h), sh = sin(h); vec3 q = vec3(p.x * cos(a), x * sin(a), p.z) * .17; vQ = vec2(x, p.z); vK = a; q = vec3(ch * q.x - sh * q.z, q.y, sh * q.x + ch * q.z) + c; vS2 = k; vH = 1.; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }`;
export const FLIT_FS = SUNF + 'in vec2 vQ; in float vK, vS2; out vec4 o; void main() { float e = smoothstep(.95, .70, vQ.x + abs(vQ.y) * .25); vec3 c = mix(vec3(.01, .012, .02), vec3(.05, .42, 1.25), e) * (.55 + .6 * vK); o = vec4(c * (uAmb * 1.2 + uSunF * .35 + .08), 1.); }';

/* ------------------------------------------------------------------ goes into the shared sky: the roof of leaves, two storeys of it, seen from below; and hills far away */
export const SKY = /* glsl */`
uniform float uRoof, uRoofLit, uBack; uniform vec3 uRay, uRoofAt;
#define uSunF (uSunCol * uBack)
//                            // uRoofAt: height of the ground below the car, seed of the holes, -
float storey(vec3 d, float h, float size, float cut, float fine_, out vec2 q) { float t = (h - uCam.y) / max(d.y, .02); q = uCam.xz + uWrap.yz + d.xz * t; float a = textureLod(uNoise, q / size, clamp(log2(t * .012), 0., 4.)).r, b = textureLod(uNoise, q / size * 4.3 + .3, clamp(log2(t * .05), 0., 5.)).r, c = fine_ > .5 ? textureLod(uNoise, q / size * 15. + .7, clamp(log2(t * .17), 0., 6.)).r : .5; return smoothstep(cut, cut + .07, a * .50 + b * .34 + c * .26); }
vec3 skyMore(vec3 d, vec3 c, float cover) {
  if (uRoof < .999) {                                                                  // hills in the morning mist, one behind the other
    float az = atan(d.x * uSunXZ.y - d.z * uSunXZ.x, dot(d.xz, uSunXZ)), warm = exp(-az * az * 2.2); for (int i = 0; i < 3; i++) { float f = float(i), n = textureLod(uNoise, vec2(az * (.55 + f * .32) + f * .37, .13 + f * .21), 0.).r, m = textureLod(uNoise, vec2(az * (2.6 + f) + f, .71), 0.).r, top = .064 - f * .017 + (n - .5) * (.110 - f * .022) + (m - .5) * .012, e = smoothstep(.0035, -.0035, d.y - top); vec3 hill = mix(uSkyHor * .78 + uHazeA * .16, uSkySun * .72, warm * .7) * (.86 - f * .19) + vec3(.0, .012, .010) * f; hill = mix(hill, uSkyHor * .9 + uSkySun * .3 * warm, smoothstep(top, top - .06, d.y) * .75); c = mix(c, hill, e * .92); }
  }
  if (uRoof > .001 && d.y > -.05) {
    vec2 q1, q2; float far = exp(-26. / max(d.y, .02) * .0125), hi = storey(d, uRoofAt.x + 34., 47., .515, 0., q1), lo = storey(d, uRoofAt.x + 20., 29., .60, uFine, q2), ray = pow(max(dot(d, uRay), 0.), 6.); vec3 wall = uHazeA * .72 + uAmb * .05, sun_ = uSunF * uRoofLit;
    float g1 = textureLod(uNoise, q1 / 3.1, 0.).r, g2 = textureLod(uNoise, q2 / 2.1, 0.).r; vec3 top_ = mix(uAmb * vec3(.055, .085, .040), uAmb * vec3(.10, .17, .05), g1) + sun_ * vec3(.050, .085, .010) * (.4 + 1.4 * g1 * g1) * (.35 + 2.4 * ray), low_ = uAmb * vec3(.030, .050, .022) * (.6 + .8 * g2) + sun_ * vec3(.020, .038, .004) * (.3 + 1.6 * ray) * g2;
    vec3 r = mix(c * (1. + 1.2 * uRoofLit * ray) * (1. + 1.3 * uRoofLit), top_, hi); r = mix(r, low_, lo); r = mix(wall, r, far * smoothstep(-.02, .16, d.y)); c = mix(c, r, uRoof);
  }
  return c + uBolt * uRoof * vec3(.16, .27, .32) * 1.9 * (.35 + .65 * exp(-d.y * 3.));
}`;
