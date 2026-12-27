// The tin traveller (finds.js): what he does. In every place he sits somewhere else and has something else with him; whoever rests the scope on him for a moment gets a wave.
import { clamp, damp, sstep } from './core.js';

const wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
/** what he does everywhere: looks about, winds down, sees who is looking, ducks when it bangs. o.pose: angles of how he sits here. Returns how much he waves */
export function tin(o, w, life, pose) {
  const { a, n } = o, EP = life.G.gun.EP, far = o.p.distanceTo(EP), bang = life.heard - far / 340, near = life.last.distanceTo(o.p) < 26 && life.shots > 0;
  if (o.seen > 0.7 && !o.greets && (o.last ?? -99) < o.t - 9) { o.greets = 3.2; o.last = o.t; }
  if (o.greets) o.greets = Math.max(0, o.greets - w);
  const hello = o.greets ? sstep(0, 0.35, o.greets) : 0, duck = bang > 0 && bang < 2.2 ? sstep(2.2, 1.0, bang) : 0, to = clamp(wrap(Math.atan2(EP.x - o.p.x, EP.z - o.p.z) - o.turn), -1.4, 1.4), up = Math.atan2(EP.y - o.p.y, Math.hypot(EP.x - o.p.x, EP.z - o.p.z));
  o.wave = damp(o.wave || 0, hello, 8, w);
  o.duck = damp(o.duck || 0, duck, duck > (o.duck || 0) ? 16 : 3, w);
  const idle = 0.7 * Math.sin(o.t * 0.31 + 1) + 0.25 * Math.sin(o.t * 0.83);
  o.look = damp(o.look || 0, hello ? to : idle, hello ? 7 : 2, w);
  for (const k in pose) a[n[k]] = pose[k];
  a[n.look] = o.look;
  a[n.head] = damp(a[n.head], (hello ? -up * 1.25 : 0.12 + 0.1 * Math.sin(o.t * 0.47)) + 0.6 * o.duck * (1 - hello), 7, w);
  a[n.lift] = o.wave * (2.45 + 0.38 * Math.sin(o.t * 9.5)) + 0.06;
  a[n.al] = (pose.al || 0) * (1 - o.wave);
  a[n.ae] = (pose.ae || 0) * (1 - o.wave);
  if (near && o.duck > 0.05) { const k = o.duck; a[n.lift] = a[n.lift] * (1 - k) + k * (2.7 + 0.1 * Math.sin(o.t * 24)); }
  a[n.key] = o.t * 1.4;
  o.roll = Math.sin(o.t * 1.3) * 0.012 + o.duck * 0.05 * Math.sin(o.t * 26);
  return o.wave;
}
/** sits at the edge with his legs hanging and holds the rod. Now and then something bites */
export function fisher(o, w, life) {
  const bite = o.t % 17 > 15.4 ? Math.sin(o.t * 21) * sstep(15.4, 15.7, o.t % 17) : 0, s = Math.sin(o.t * 0.9);
  tin(o, w, life, { ll: -1.42 + 0.10 * Math.sin(o.t * 1.9), lr: -1.42 + 0.10 * Math.sin(o.t * 1.9 + 2.2), lk: 1.30 + 0.22 * Math.sin(o.t * 1.9 + 0.5), lq: 1.30 + 0.22 * Math.sin(o.t * 1.9 + 2.7), al: -0.55, ae: -0.55, ar: -0.75 + 0.05 * s, ax: -0.55, prop: 1.15 + 0.05 * s + 0.07 * bite });
}
