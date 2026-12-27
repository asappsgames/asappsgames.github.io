// The numbers every shader shares, and the light script of a road: which light stands at which metre.
// A road gives a list of "looks" (all colours of sky, air and sun together) and keys [metre, look]; between two keys the looks blend.
import * as THREE from 'three';
import { V3, clamp, lerp, sstep, keyed } from './util.js';

const COLOURS = ['uSkyTop', 'uSkyMid', 'uSkyHor', 'uSkySun', 'uSunCol', 'uCloudLit', 'uCloudAmb', 'uHazeA', 'uHazeB', 'uAmb'], AIR = ['density', 'height', 'far'];

export class Light {
  constructor() {
    const v = (value) => ({ value });
    this.U = {
      uTime: v(0), uBolt: v(0), uMirW: v(0), uTun: v(0), uDawn: v(0), uWake: v(0), uFine: v(1), uStill: v(1), uStars: v(0), uCloudTurn: v(0), uCam: v(new V3()), uSun: v(new V3(0, 0, -1)), uSunXZ: v(new THREE.Vector2(0, -1)),
      uMoon: v(new THREE.Vector4(0, 1, 0, 0)), uHaze: v(new V3(0.0022, 60, 0)), uGust: v(new THREE.Vector4(0, 0, 0, 1)), uBlow: v(0), uCourse: v(new V3(0, 1, 1)), uWrap: v(new V3()), uNoise: v(null), uClouds: v(null), uGround: v(null), uWall: v(null),
    };
    for (const k of COLOURS) this.U[k] = v(new V3());
    // what only the road, the water and the last pass need
    this.R = { uM0: v(null), uM1: v(null), uM2: v(null), uScreen: v(new THREE.Vector2(1, 1)), uMirVP: v(new THREE.Matrix4()), uMirOld: v(0), uMirCar: v(new THREE.Vector4()), uMirMove: v(new V3()), uRoadMir: v(1), uSeaMir: v(0), uRain: v(1), uWet: v(1) };
    this.shot = { exposure: 1, warm: 0, saturation: 1.12 };
  }
  /** sunHeading: the direction the sun rises in. */
  use(road, course) {
    this.road = road; this.course = course; const g = road.light, th = course.th(road.finish) + g.sun.side; this.az = th; this.U.uSunXZ.value.set(Math.sin(th), -Math.cos(th));
    this.U.uCourse.value.set(course.S0, 1 / course.length, 1 / (course.length / 6));
    this.moon = g.moon ? new V3(Math.sin(g.moon.heading) * Math.cos(g.moon.up), Math.sin(g.moon.up), -Math.cos(g.moon.heading) * Math.cos(g.moon.up)) : null;
  }
  /** cs: metre whose light counts. time: seconds since the start of the run, for lightning. after: seconds since the finish. */
  set(cs, time, after, calm) {
    const { U, R, road } = this, g = road.light, k = keyed(g.keys, cs), i = Math.min(g.looks.length - 2, k | 0), f = k - i, A = g.looks[i], B = g.looks[i + 1];
    for (const n of COLOURS) U[n].value.copy(A[n]).lerp(B[n], f); U.uHaze.value.set(lerp(A.density, B.density, f), lerp(A.height, B.height, f), lerp(A.far, B.far, f));
    const [t0, t1] = g.tunnel || [1e9, 1e9]; U.uTun.value = cs > t0 + 2 && cs < t1 ? sstep(t0 + 2, t0 + 40, cs) * (1 - sstep(t1 - 60, t1, cs)) : 0;
    U.uDawn.value = sstep(g.dawn[0], g.dawn[1], cs); U.uTime.value = time % 1000; const night = 1 - sstep(g.night[0], g.night[1], cs); U.uStars.value = night * (1 - U.uTun.value);
    U.uClouds.value = this.skies[night > 0.5 ? 0 : this.skies.length - 1];                             // the first sky belongs to the night, the last one to the morning
    // lightning far away: two short beats
    let b = 0; for (const t of g.bolts || []) { const d = (time % 60) - t; if (d > 0 && d < 0.9) b = Math.max(b, Math.exp(-d * 9) + (d > 0.13 ? 0.75 * Math.exp(-(d - 0.13) * 6) : 0)); }
    U.uBolt.value = b * (calm ? 0.1 : lerp(0.16, 0.42, night)); U.uAmb.value.x += b * 0.06 * night; U.uAmb.value.y += b * 0.08 * night; U.uAmb.value.z += b * 0.13 * night;
    const el = keyed(g.sun.height, cs) + Math.min(g.sun.rise ?? 0.022, after * 0.0006), ce = Math.cos(el); U.uSun.value.set(Math.sin(this.az) * ce, Math.sin(el), -Math.cos(this.az) * ce);
    if (this.moon && night > 0) { U.uMoon.value.set(this.moon.x, this.moon.y, this.moon.z, night); U.uCloudTurn.value = night > 0.5 ? g.moon.heading - this.az : 0; } else { U.uMoon.value.w = 0; U.uCloudTurn.value = 0; }
    R.uRain.value = keyed(g.rain, cs); R.uWet.value = keyed(g.wet, cs);
    this.shot.exposure = keyed(g.exposure, cs); this.shot.warm = clamp(U.uDawn.value + U.uTun.value * 0.7 + (g.warm ? keyed(g.warm, cs) : 0), 0, 1); this.shot.saturation = lerp(1.14, 1.08, U.uDawn.value);
  }
}
