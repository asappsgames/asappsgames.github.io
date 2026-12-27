// Small life after the rain: fireflies, the dandelions, two snails in a race, frogs that leap over the road, beetles on their way home, the big frog of the pond.
import * as THREE from 'three';
import { V3, clamp, damp, lerp, sstep, rng } from '../../util.js';
import { ADD } from '../../place.js';
import { propFS } from '../../shaders.js';
import { FLY_VS, FLY_FS, ROAM_VS, SEED_VS } from '../r11/life.js';
import { flies, FROGS } from './plan.js';
import { floorAt } from '../r11/land.js';
import { PROP } from './wet.js';
import { AT, RACE, lead, NOW } from './shape.js';

export class Life {
  constructor(place, { put, keep, material }, U) {
    const quad = keep(new THREE.PlaneGeometry(2, 2)), r = rng(94), { plain: course, props, kits } = place, many = (L) => { const g = keep(new THREE.InstancedBufferGeometry()); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(L), 4)); g.instanceCount = L.length / 4; g.boundingSphere = new THREE.Sphere(new V3(), 1); return g; }; this.place = place; this.p = new V3(); this.row = {};
    this.u = { uCheer: { value: 0.6 }, uRoam: { value: new V3() }, uLoose: { value: new THREE.Vector4() }, uWindy: { value: new THREE.Vector4() } }; const all = { ...U, ...this.u }; this.lamps = put(many(flies), material(FLY_VS, FLY_FS, all, ADD), 16, false); this.roam = put(many(Array.from({ length: 1040 }, () => r())), material(ROAM_VS, FLY_FS, all, ADD), 16, false);
    this.clocks = kits.by.clockstem.items.map((q, i) => ({ s: q.s, i, x: q.x, y: q.y + 34 * q.sy, z: q.z, t: 0, th: course.th(q.s) + Math.PI })); const A = [], B = []; for (const c of this.clocks) for (let i = 0; i < 96; i++) { const y = 1 - (i + 0.5) / 96 * 1.86, a = i * 2.39996, k = Math.sqrt(1 - y * y); A.push(Math.cos(a) * k, y, Math.sin(a) * k, r()); B.push(c.x, c.y, c.z, c.i); }
    { const s = props.geo.seed, g = keep(new THREE.InstancedBufferGeometry()); g.index = s.index; for (const k in s.attributes) g.setAttribute(k, s.attributes[k]); g.setAttribute('jA', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('jB', new THREE.InstancedBufferAttribute(new Float32Array(B), 4)); g.instanceCount = A.length / 4; g.boundingSphere = new THREE.Sphere(new V3(), 1); this.seeds = put(g, material(SEED_VS, propFS(PROP), all, { side: THREE.DoubleSide }, { ROOMS: 1 }), 2, false); }
    this.frogs = kits.by.frog.items.map((q, i) => (q.tag === 30 ? { q, i, at: FROGS.find(([s]) => s === q.s) } : null)).filter(Boolean); this.big = kits.by.frog.items.findIndex((q) => q.tag === 2); this.pads = [[AT.basin + 44, -34], [AT.basin - 34, 30]].map(([s, l]) => { const a = course.row(s, {}); return new V3(a.x + Math.cos(a.th) * l, 0.6, a.z + Math.sin(a.th) * l); }); this.ring = -1;
    this.march = ['stag', 'ladybird'].flatMap((k) => (kits.by[k]?.items || []).map((q, i) => (q.tag === 40 ? { K: kits.by[k], q, i, s: q.s, sd: Math.sign(q.lat) } : null)).filter(Boolean)); this.horn = 0;
  }
  /** t: clock, h: seconds, s: OLD metre of the car, N: numbers of the shaders, dark: how many fireflies fly about (the rain keeps them at home). */
  move(t, h, s, N, dark) {
    const { place, u, row } = this, { plain: course, kits } = place, put = (q, m, l, y, yaw) => { const a = course.row(m, row); q.x = a.x + Math.cos(a.th) * l; q.z = a.z + Math.sin(a.th) * l; q.y = y ?? a.y; q.yaw = a.th + yaw; q.s = m; q.lat = l; q.base = a.y; return q; };
    { const z = sstep(AT.ringEnd + 60, AT.ringEnd - 20, s) * (1 - sstep(AT.ring + 40, AT.ring - 60, s)); u.uRoam.value.set(dark, course.y(clamp(s - 30, AT.door, 5800)), z); this.roam.visible = dark > 0.01; }
    // the dandelions let go when somebody drives past
    this.clocks.forEach((c, i) => { const on = s < c.s + 34 && s > c.s - 900; if (!on) c.t = s <= c.s - 900 ? 99 : 0; else c.t += h || 0.0001; if (h === 0 && s < c.s - 60) c.t = 6; u.uLoose.value[['x', 'y', 'z'][i]] = c.t; }); { let b = this.clocks[0]; for (const c of this.clocks) if (Math.abs(c.s - s) < Math.abs(b.s - s)) b = c; u.uWindy.value.set(Math.sin(b.th) * 0.9 + 0.2, -Math.cos(b.th) * 0.9, 0, 0); this.seeds.visible = this.clocks.some((c) => s < c.s + 420 && s > c.s - 240); }
    // the race of the snails: they are never further apart than a horn. Their numbers ride on the shells
    if (s < RACE.s + 720 && s > RACE.s - 260) { const K = kits.by.snail, near = s < RACE.s + 100 && s > RACE.s - 20 ? 1 : 0; this.horn = damp(this.horn, near, near ? 6 : 0.9, h || 0.016); N.uHorn.value = Math.min(1, this.horn * 0.8 + NOW.bump * 0.4); for (let i = 0; i < 2; i++) { const m = RACE.s - lead(s, i), q = put(K.items[i], m, RACE.lat[i], course.y(m) - 0.1, -Math.PI / 2 + 0.05 * Math.sin(t * 0.7 + i)); kits.write(K, i); const f = kits.by[i ? 'flag2' : 'flag1']; put(f.items[0], m + 1.2, RACE.lat[i], q.y + 7.4 + 0.12 * Math.sin(t * 2 + i), Math.PI / 2 + 0.12 * Math.sin(t * 1.4 + i)); kits.write(f, 0); if (i) N.uLead.value.y = m + 4; else N.uLead.value.x = m + 4; } }
    // frogs over the road, just ahead of us
    for (const { q, i, at: [m, sd] } of this.frogs) { if (Math.abs(s - m) > 460) continue; const a = clamp((m + 66 - s) / 84, 0, 1), w = course.hw(m) + 7, l = sd * lerp(w, -w, a), k = Math.sin(a * Math.PI), y = lerp(course.y(m) + floorAt(course, m, sd, 6) - course.y(m), course.y(m) + floorAt(course, m, -sd, 6) - course.y(m), a); put(q, m - 6 * a, l, y + 15 * k + (a === 0 || a === 1 ? 0.12 * Math.max(0, Math.sin(t * 5 + m)) : 0), sd > 0 ? -Math.PI / 2 : Math.PI / 2); q.sz = 0.62 * (1 + 0.5 * k); q.sy = 0.62 * (1 - 0.2 * k); kits.write(kits.by.frog, i); }
    if (this.big >= 0 && s < 3300 && s > 2600) { const K = kits.by.frog, q = K.items[this.big], a = clamp((AT.lip - 4 - s) / 106, 0, 1), [A, B] = this.pads, k = Math.sin(a * Math.PI); q.x = lerp(A.x, B.x, a); q.z = lerp(A.z, B.z, a); q.y = 0.6 + 32 * 4 * a * (1 - a) - (a >= 1 ? 9 : 0); q.sz = 1.25 * (1 + 0.45 * k); q.sy = 1.25 * (1 - 0.18 * k); q.yaw = Math.atan2(B.x - A.x, -(B.z - A.z)); kits.write(K, this.big); if (a >= 1) this.ring = Math.max(0, this.ring) + h; else this.ring = -1; N.uRing.value.set(B.x, B.z, Math.max(0, this.ring)); }
    // the clockwork mouse runs a while beside us through the kitchen, until its spring has run down
    if (s < 260 && s > -300 && kits.by.mouse) { const q = kits.by.mouse.items[0], m = clamp(s < 62 ? 6 - (62 - s) * 0.92 : 6, -112, 6), run = m < 5 && m > -111 ? 1 : 0; put(q, m, -(course.hw(m) + 6.4) + 0.5 * run * Math.sin(m * 0.21), 12 + 0.25 * run * Math.abs(Math.sin(m * 0.9)), Math.PI + 0.10 * run * Math.cos(m * 0.21)); q.base = 12; kits.write(kits.by.mouse, 0); }
    // beetles walk home along the edge, one behind the other
    if (s < 1700 && s > 300) { const go = (t * 1.5) % 162; for (const { K, q, i, s: s0, sd } of this.march) { const m = s0 - go; if (Math.abs(m - s) > 300) continue; put(q, m, sd * (course.edge(m, sd) + 1.6), course.y(m) - 0.1 + 0.05 * Math.sin(t * 9 + i), Math.PI); kits.write(K, i); } }
  }
}
