// The best run of a road, small enough to keep: five times a second where the car was, as text (about 3 KB for 90 seconds).
// Layout: version, car number, samples per second, then per sample: metres since the last one in mm (16 bit), lat in mm / 1 (16 bit), heading (8 bit). Base64.
import { CAR_IDS } from './garage.js';
import { clamp } from './util.js';

const RATE = 5, HEAD = 8, SIZE = 5;

export class Recorder {
  constructor() { this.reset(); }
  reset() { this.rows = []; this.next = 0; }
  /** Call after every step of a race. */
  add(time, S) { while (time >= this.next) { this.rows.push(S.s, S.lat, S.psi); this.next += 1 / RATE; } }
  text(carId, start, time) {
    const n = this.rows.length / 3, b = new DataView(new ArrayBuffer(HEAD + n * SIZE)); b.setUint8(0, 1); b.setUint8(1, CAR_IDS.indexOf(carId)); b.setUint8(2, RATE); b.setFloat32(4, time); let at = start;
    for (let i = 0; i < n; i++) { const o = HEAD + i * SIZE, d = clamp(Math.round((this.rows[i * 3] - at) * 1000), 0, 65535); at += d / 1000; b.setUint16(o, d); b.setInt16(o + 2, clamp(Math.round(this.rows[i * 3 + 1] * 1000), -32768, 32767)); b.setInt8(o + 4, clamp(Math.round(this.rows[i * 3 + 2] * 100), -127, 127)); }
    let s = ''; const u = new Uint8Array(b.buffer); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]); return btoa(s);
  }
}

export class Ghost {
  /** Returns null when the text is not a run of this version. */
  static read(text, start) { try { const s = atob(text), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); return u.length > HEAD + 3 * SIZE && u[0] === 1 && CAR_IDS[u[1]] ? new Ghost(new DataView(u.buffer), start) : null; } catch { return null; } }
  constructor(b, start) {
    this.car = CAR_IDS[b.getUint8(1)]; this.rate = b.getUint8(2); this.time = b.getFloat32(4); const n = this.n = Math.floor((b.byteLength - HEAD) / SIZE); this.s = new Float64Array(n); this.lat = new Float32Array(n); this.psi = new Float32Array(n); let at = start;
    for (let i = 0; i < n; i++) { const o = HEAD + i * SIZE; at += b.getUint16(o) / 1000; this.s[i] = at; this.lat[i] = b.getInt16(o + 2) / 1000; this.psi[i] = b.getInt8(o + 4) / 100; } this.i = 0;
  }
  /** Where it was at a time: written into o { s, lat, psi, v }. */
  at(t, o) {
    const f = clamp(t * this.rate, 0, this.n - 1.001), i = f | 0, u = f - i, c = (a) => { const p0 = a[Math.max(i - 1, 0)], p1 = a[i], p2 = a[i + 1], p3 = a[Math.min(i + 2, this.n - 1)]; return p1 + 0.5 * u * (p2 - p0 + u * (2 * p0 - 5 * p1 + 4 * p2 - p3 + u * (3 * (p1 - p2) + p3 - p0))); };
    o.s = c(this.s); o.lat = c(this.lat); o.psi = c(this.psi); o.v = (this.s[i + 1] - this.s[i]) * this.rate; o.over = t * this.rate > this.n - 1; return o;
  }
  /** Seconds the player is behind it (minus: ahead), at the same metre of road. */
  gap(time, s) { const S = this.s, n = this.n; let i = this.i; if (S[i] > s) i = 0; while (i < n - 2 && S[i + 1] < s) i++; this.i = i; return time - (i + clamp((s - S[i]) / Math.max(S[i + 1] - S[i], 0.01), 0, 1)) / this.rate; }
}
