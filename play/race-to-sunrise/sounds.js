// What you hear. The list for the sound maker, and the loops that follow the car (engine, wind, rain, tyres, the nearest rival).
import { clamp, lerp } from './util.js';
import { R1B_SOUNDS } from './roads/r1b-sounds.js';
import { R2_SOUNDS } from './roads/r2/sounds.js';
import { R2B_SOUNDS } from './roads/r2b/sounds.js';
import { R3_SOUNDS } from './roads/r3/sounds.js';
import { R3B_SOUNDS } from './roads/r3b/sounds.js';
import { R4_SOUNDS } from './roads/r4/sounds.js';
import { R4B_SOUNDS } from './roads/r4b/sounds.js';
import { R5_SOUNDS } from './roads/r5/sounds.js';
import { R5B_SOUNDS } from './roads/r5b/sounds.js';
import { R6_SOUNDS } from './roads/r6/sounds.js';
import { R7_SOUNDS } from './roads/r7/sounds.js';
import { R7B_SOUNDS } from './roads/r7b/sounds.js';
import { R8_SOUNDS } from './roads/r8/sounds.js';
import { R8B_SOUNDS } from './roads/r8b/sounds.js';

export const SOUNDS = {
  volt: { seconds: 4, loop: true, set: 'volt', prompt: 'Electric race car motor at steady high speed heard from just behind the car: clean rising-turbine whine with two close harmonics, a soft magnetic hum underneath and a faint inverter shimmer on top, no combustion, no gear changes, constant pitch, seamless loop, dry, no music' },
  // two voices for later, for the cars of the same name. They are only listed, nothing plays them yet: when the files are there, let game.js call hum.own('kettle', volume) while that car drives (the engine goes on under it)
  kettle: { seconds: 5, loop: true, set: 'kettle', prompt: 'Small copper kettle on the boil heard from very close: soft steady bubbling water, a thin gentle breath of steam from the spout, now and then a tiny tick of the lid, cosy, no whistle, no fire crackle, no engine, seamless loop, dry, no music' },
  fathom: { seconds: 5, loop: true, set: 'fathom', prompt: 'Inside a small old deep-sea submarine under way: low warm electric hum, slow regular swish of a propeller through water, very faint creak of a brass hull, calm, no sonar ping, no alarm, no engine roar, seamless loop, dry, no music' },
  ...R1B_SOUNDS, ...R2_SOUNDS, ...R2B_SOUNDS, ...R3_SOUNDS, ...R3B_SOUNDS, ...R4_SOUNDS, ...R4B_SOUNDS, ...R5_SOUNDS, ...R5B_SOUNDS, ...R6_SOUNDS, ...R7_SOUNDS, ...R7B_SOUNDS, ...R8_SOUNDS, ...R8B_SOUNDS,
  engine: { seconds: 4, loop: true, prompt: 'Exotic mid-engined sports car engine at steady high revs, heard from just behind the car, smooth metallic howl with a deep growl underneath, constant pitch, seamless loop, dry, no gear changes, no music' },
  rival: { seconds: 4, loop: true, prompt: 'Rival racing car engine at steady high revs a few metres away, raspier and slightly higher than a V8, constant pitch, seamless loop, dry, no music' },
  wind: { seconds: 6, loop: true, prompt: 'Strong rushing wind at very high speed around an open microphone on a car, steady, airy, no engine, seamless loop, no music' },
  rain: { seconds: 6, loop: true, prompt: 'Steady night rain on wet asphalt with tyre spray hiss, close and wide, no thunder, seamless loop, no music' },
  skid: { seconds: 3, loop: true, prompt: 'Wide racing tyres sliding on wet asphalt, long smooth screech with water hiss, steady, seamless loop, no engine, no music' },
  scrape: { seconds: 2, loop: true, prompt: 'Car body grinding along a steel barrier at speed, sparks, harsh metal scrape, steady, seamless loop, no music' },
  burn: { seconds: 3, loop: true, prompt: 'Steady roaring jet flame, bright and pressurised, close, seamless loop, no music' },
  nitro: { seconds: 1.4, prompt: 'Nitrous boost firing in a race car: short hiss, then a hard punchy ignition whoosh that opens up, close, no music' },
  pass: { seconds: 1, prompt: 'Fast car rushing past very close on a wet road, quick doppler whoosh with spray, no music' },
  splash: { seconds: 1.2, prompt: 'Racing car hitting a wide puddle at very high speed: hard slap of water under the floor, then a tall curtain of spray hissing down, close, no music' },
  bump: { seconds: 0.6, prompt: 'Two sports cars knock into each other side by side at speed, short solid body thud with a little rattling carbon, no glass, no music' },
  land: { seconds: 1.4, prompt: 'Heavy sports car landing on a road after a long jump: deep suspension slam, scraping sparks, tyre chirp, big and cinematic, no music' },
  pop: { seconds: 0.5, prompt: 'Single exhaust backfire pop of a race car, sharp crack with a short flame puff, close, no music' },
  beep: { seconds: 0.4, prompt: 'One low, clean electronic start light tone, short, slight city echo, no music' },
  go: { seconds: 0.9, prompt: 'One high, clean electronic start signal, bright and confident, short echo between buildings, no music' },
  finish: { seconds: 3, prompt: 'Huge soft cinematic impact with a long shimmering tail, like a wall of warm light opening, no melody, no voices' },
  music: { seconds: 75, loop: true, music: true, prompt: 'instrumental driving synthwave with modern electronic drums at 118 BPM, starts dark and pulsing with a deep analogue bass, builds with arpeggios and wide pads, drops to almost nothing around 50 seconds, then opens into a bright, emotional, major-key finale; polished, cinematic, no vocals' },
};

const LOOPS = ['engine', 'rival', 'wind', 'rain', 'skid', 'scrape', 'burn'];

export class Hum {
  constructor(sound) { this.sound = sound; this.loops = {}; this.t = 0; this.quiet = 1; this.goal = 1; }
  say(name, o) { return this.sound?.play(name, o); }
  /** All loops start silent; set() brings them up. bed: the loop that belongs to the weather and the ground of a road (road.bed, a name in SOUNDS). engine: a car's own voice (garage.js). tune: the music of a road (road.music, a name that starts with 'music'); as long as its file is not made, the first road's music plays. */
  begin(bed = 'rain', engine = 'engine', tune = 'music') { if (this.on) { if (bed !== this.bed || engine !== this.engine || tune !== this.tune) { this.end(0.3); this.begin(bed, engine, tune); } return; } this.bed = bed; this.engine = engine; this.tune = this.plays = tune; this.on = true; for (const n of LOOPS) this.loops[n] = this.say(n === 'rain' ? bed : n === 'engine' ? engine : n, { loop: true, volume: 0 }); this.loops.music = this.say(tune, { loop: true, volume: 0.5, fadeIn: 1.2 }); }
  end(fade = 0.4) { if (!this.on) return; this.on = false; for (const n in this.loops) this.loops[n]?.stop(fade); this.loops = {}; }
  /** A loop that belongs to one road (ropes in the wind, planks): call it whenever its loudness changes. Pause and end treat it like all others. */
  own(name, volume, rate = 1) { if (!this.on) return; this.loops[name] ||= this.say(name, { loop: true, volume: 0 }); (this.owned ||= {})[name] = [volume, rate]; }
  hold(paused) { this.goal = paused ? 0 : 1; }
  /** mode: 'attract' | 'table' | 'grid' | 'race' | 'after'. pitch: of this car's engine. soft: the flame in the garage only hisses. */
  set(dt, { mode, S, race, rain, tunnel, pitch, slow, calmMusic, soft }) {
    this.quiet += (this.goal - this.quiet) * Math.min(1, dt * 6); if (!this.on || (this.t += dt) < 0.05) return; this.t = 0; if (this.plays !== 'music' && this.sound?.info?.music && !this.sound.info[this.plays]) { const I = this.sound.info, first = this.plays.replace(/b$/, ''); this.loops.music?.stop(0); this.plays = first !== this.plays && I[first] && this.sound.sets?.has(I[first].set) ? first : 'music'; this.loops.music = this.say(this.plays, { loop: true, volume: 0.5, fadeIn: 1.2 }); }                                         // a tune that is not made yet: that of the first side of the road, or the general one
    for (const n in this.owned) this.loops[n]?.set({ volume: this.quiet * this.owned[n][0], rate: this.owned[n][1] }, 0.15); const L = this.loops, q = this.quiet, live = mode === 'race' || mode === 'grid', s = lerp(0.62, 1, clamp((slow - 0.3) / 0.7, 0, 1)), hush = S.air ? 0.35 : 1, v = clamp(S.v / 95, 0, 1);
    L.engine?.set({ rate: (0.55 + S.rpm * 0.85) * s * pitch, volume: q * (live ? 0.34 + 0.22 * S.rpm : mode === 'after' ? 0.10 + S.v * 0.004 : 0.10) * hush * (1 + 0.3 * tunnel) * (this.engine === 'engine' ? 1 : clamp(S.rpm * 3.5, 0, 1)) }, 0.06); L.wind?.set({ volume: q * v * v * (S.air ? 0.55 : 0.36), rate: 0.75 + S.v * 0.005 }, 0.1);
    L.rain?.set({ volume: q * (0.10 + 0.45 * rain * (1 - tunnel)) * (mode === 'after' ? 0.3 : 1) }, 0.3); L.music?.set({ volume: (S.air ? 0.30 : calmMusic ? 0.38 : 0.55) * lerp(0.35, 1, q) }, 0.3);
    let near = null, d = 1e9; for (const r of race?.rivals || []) if (Math.abs(r.s - S.s) < d) { d = Math.abs(r.s - S.s); near = r; } L.rival?.set(near && live ? { volume: q * 0.42 * Math.exp(-d / 14) * hush, rate: (0.75 + 0.55 * clamp(near.v / 90, 0, 1) + (near.s > S.s ? -0.03 : 0.03)) * s, pan: clamp((near.lat - S.lat) / 6, -0.8, 0.8) } : { volume: 0 }, 0.1);
    L.skid?.set({ volume: q * (S.drift ? 0.36 : mode === 'race' && race.time < 0.9 ? 0.25 : 0), rate: 0.9 + S.v * 0.002 }, 0.08); L.scrape?.set({ volume: q * (S.scrape > 0.3 && live ? 0.45 : 0), pan: S.scrapeSd * 0.5 }, 0.05); L.burn?.set({ volume: q * (S.burn ? (soft ? 0.12 : 0.5) : 0) }, 0.12);
  }
}
