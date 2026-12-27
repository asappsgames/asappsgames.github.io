// Light, sights and sounds of r2b by metres of its road. The looks grow from the night of r2 to a morning of its own; the rock itself glows when the sun reaches into the slit.
import * as THREE from 'three';
import { V3, clamp, lin, sstep } from '../../util.js';
import { AT, CUT } from './shape.js';

const night = {
  uSkyTop: lin('#040817', 0.75), uSkyMid: lin('#0a1130', 0.80), uSkyHor: lin('#1a2852', 0.85), uSkySun: lin('#22386a', 0.90), uSunCol: new V3(0, 0, 0), uCloudLit: new V3(0, 0, 0), uCloudAmb: new V3(0, 0, 0),
  uHazeA: lin('#1c2c60', 0.55), uHazeB: lin('#2c2450', 0.50), uAmb: lin('#5a68b8', 0.98), density: 0.00080, height: 60, far: 0.72,
};
const towers = { ...night, uAmb: lin('#6470bc', 1.35), uHazeA: lin('#3a2c50', 0.42), uHazeB: lin('#54342e', 0.36), density: 0.0024, height: 30, far: 0.30 };
const gorge = { ...night, uSkyTop: lin('#0a1640', 0.9), uSkyMid: lin('#1e3678', 0.95), uSkyHor: lin('#5470b4', 1.0), uSkySun: lin('#9c7ca4', 1.05), uCloudAmb: lin('#28346c', 0.30), uHazeA: lin('#2a4080', 0.55), uHazeB: lin('#3c3c78', 0.52), uAmb: lin('#6076c8', 1.30), density: 0.00055, height: 140, far: 0.78 };
const hole = { ...night, uHazeA: lin('#c87434', 0.16), uHazeB: lin('#b05a28', 0.15), uAmb: lin('#7a5648', 0.50), density: 0.0030, height: 900, far: 0 };
const kettle = {
  uSkyTop: lin('#16306e', 0.82), uSkyMid: lin('#3a5698', 0.90), uSkyHor: lin('#8c7ca4', 0.88), uSkySun: lin('#ff9c68', 0.95), uSunCol: new V3(0.30, 0.11, 0.05), uCloudLit: new V3(1.5, 0.42, 0.24), uCloudAmb: lin('#4a589c', 0.50),
  uHazeA: lin('#70506a', 0.42), uHazeB: lin('#8a5448', 0.38), uAmb: lin('#6870b4', 0.92), density: 0.0026, height: 40, far: 0.25,
};
const slit = {
  uSkyTop: lin('#2c5098', 0.92), uSkyMid: lin('#8886b4', 1.0), uSkyHor: lin('#eca078', 1.0), uSkySun: lin('#ffa84c', 1.7), uSunCol: new V3(4.2, 1.75, 0.55), uCloudLit: new V3(3.2, 1.15, 0.46), uCloudAmb: lin('#7470a4', 0.58),
  uHazeA: lin('#f08a48', 0.62), uHazeB: lin('#d06a3c', 0.56), uAmb: lin('#b4705c', 1.05), density: 0.0030, height: 44, far: 0.35,
};
const gold = {
  uSkyTop: lin('#3c68b0', 0.98), uSkyMid: lin('#a090b4', 1.05), uSkyHor: lin('#eca47c', 1.05), uSkySun: lin('#ffaa48', 1.85), uSunCol: new V3(5.0, 2.3, 0.80), uCloudLit: new V3(3.5, 1.45, 0.62), uCloudAmb: lin('#8276aa', 0.62),
  uHazeA: lin('#d48e74', 0.95), uHazeB: lin('#b4828c', 0.88), uAmb: lin('#9088b8', 1.16), density: 0.00038, height: 120, far: 1,
};
const sun = {
  uSkyTop: lin('#4878bc', 1.0), uSkyMid: lin('#a89cbc', 1.1), uSkyHor: lin('#f2b488', 1.1), uSkySun: lin('#ffb450', 2.0), uSunCol: new V3(5.8, 2.95, 1.10), uCloudLit: new V3(3.8, 1.8, 0.85), uCloudAmb: lin('#8c80b2', 0.64),
  uHazeA: lin('#dc9a7a', 1.0), uHazeB: lin('#bc8c90', 0.92), uAmb: lin('#9a90ba', 1.2), density: 0.00034, height: 130, far: 1,
};
export const LOOKS = [night, towers, gorge, hole, kettle, slit, gold, sun], KEYS = [[AT.towers - 120, 0], [AT.towers + 60, 1], [AT.out - 160, 1], [AT.out - 20, 2], [AT.tunnel - 8, 2], [AT.tunnel + 26, 3], [AT.hole - 36, 3], [AT.hole + 6, 4], [AT.slit + 60, 4.15], [AT.slit + 330, 5], [AT.exit - 10, 5], [AT.exit + 70, 6], [AT.leave + 200, 6.3], [AT.finish, 7]];

export const SCRIPT = {
  line: [[AT.hole, 62], [AT.kettle + 120, 46], [AT.slit, 34], [AT.slit + 230, 18], [AT.slit + 330, 4], [AT.slit + 420, -8], [AT.exit, -14]], soft: [[AT.hole, 8], [AT.slit + 300, 6], [AT.exit, 5]], sunlit: [[AT.tunnel + 40, 0], [AT.hole, 0.8], [AT.slit, 1]],
  venus: [[0, 0], [AT.out, 0], [AT.lip, 0.35], [AT.tunnel, 0.5], [AT.hole, 0.8], [AT.slit, 0.4], [AT.exit, 0]], cloud: [[AT.out - 300, 0], [AT.lip, 0.3], [AT.tunnel, 0.5], [AT.hole, 0.9], [AT.slit, 1]], milky: [[AT.out, 1], [AT.tunnel, 0.75], [AT.hole, 0.1]],
  storm: [[0, 0.05], [220, 0.05], [320, 0.12], [860, 0.12], [AT.towers, 0.10], [AT.out - 60, 0.04], [AT.hole, 0.05], [AT.slit + 260, 0.10], [AT.slit + 400, 0.24], [AT.exit, 0.20], [AT.exit + 200, 0.10], [AT.finish, 0.05]], wind: [[0, 3], [400, 7], [AT.towers, 4], [AT.hole, 2], [AT.exit, 5], [AT.finish, 4]], disc: [[AT.slit + 100, 0], [AT.slit + 230, 0.7], [AT.slit + 330, 1]],
};
export const FIRE = [[AT.hole, new V3(3.4, 0.68, 0.22)], [AT.slit, new V3(4.8, 1.25, 0.36)], [AT.slit + 400, new V3(6.4, 2.2, 0.62)], [AT.exit + 100, new V3(5.6, 2.2, 0.76)], [AT.finish, new V3(5.9, 2.8, 1.05)]];
/** What can be seen from metre s at all. */
export const shows = (s) => ({ plain: !(s > AT.tunnel && s < AT.exit - 330), floor: s > AT.out - 330 && s < AT.tunnel + 30 });

/** The asphalt: like roadMesh of meshes.js, but beside the passage it ends at the main road; there the wagons are the ground. */
export function roadGeometry(course) {
  const cols = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1], P = [], N = [], R = [], W = [], I = [], rows = [], p = new V3(), r = new V3(), u = new V3(), f = new V3(), clip = (s) => s > CUT.from - CUT.open - 4 && s < CUT.to + CUT.open + 4;
  for (const [a, b] of course.road.asphalt) { const n = Math.round((b - a) / 3), base = P.length / 3; for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n, hw = course.hw(s), left = clip(s) ? hw + 0.06 : course.edge(s, -1), right = course.edge(s, 1); for (const c of cols) { const lat = c * (c < 0 ? left : right); course.place(s, lat, 0, p, r, u, f); P.push(p.x, p.y, p.z); N.push(u.x, u.y, u.z); R.push(s, lat); W.push(hw); } if (i < n) { rows.push([s, I.length]); for (let j = 0; j < 6; j++) { const q = base + i * 7 + j; I.push(q, q + 1, q + 7, q + 1, q + 8, q + 7); } } } }
  const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', F(P, 3)); g.setAttribute('normal', F(N, 3)); g.setAttribute('aR', F(R, 2)); g.setAttribute('aW', F(W, 1)); g.setIndex(I); return { g, rows };
}

/** Sounds and hints along the way. */
export function hear(place, { h, s, was, me }) {
  if (h <= 0) return; const by = (m) => was < m && s >= m && s - was < 30, say = (n, o) => place.say?.(n, o); if (by(AT.lip - 34)) say('canyon-planks', { volume: 0.7 }); if (by(AT.exit - 120)) say('canyon-whistle', { volume: 0.6 }); if (by(CUT.from - 260)) say('canyon-whistle', { volume: 0.4, rate: 1.05 }); if (by(AT.finish + 60)) say('canyon-eagle', { volume: 0.45 });
  if (s > CUT.from - 380 && s < CUT.from - 130) place.hint?.('train'); else if (s > CUT.from - 40) place.hintDone?.('train'); place.loop?.('canyon-deck', me?.cut ? 0.6 * clamp(me.v / 60, 0, 1.2) : 0, 0.8 + 0.25 * clamp((me?.v || 0) / 60, 0, 1.3));
}
