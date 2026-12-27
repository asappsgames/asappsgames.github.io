// The cars: how they look and how they drive. Everything you feel in the first ten seconds comes from "drive".
//   top   share of the road's pace it can hold on a straight, bend: the same in a bend
//        pull   how hard it pulls away, m/s2          nerve  how fast it answers the wheel, 1/s
//   side  how fast it can cross the road, m/s         slide  { side, nerve, cost: speed lost in a straight and in a bend, hold: how far it swings round, tail: how long it goes on after you let go }
//   tank  how fast a slide fills the nitro            push   what the nitro adds, m/s              heft   who gives way in a knock
//   loose 0..1: how little puddles, drifts and ice bother it, and how much at home it is on sand and snow (optional)                              gearless  one long gear, no kicks (optional)
//   half  half the width in metres, for walls (left out: 1.08)                             kind   how much of its sideways speed it takes off by itself in the last metre before a wall, 1/s (optional, for small quick cars)
// Optional for the look and the sound: glass (how dark: 0.5 clear .. 0.8 dark), cam { dist: [phone, wide], h: [phone, wide] } added to the chase camera, engine (its own loop in sounds.js, also the name of its sound set), flame (as in looks.js), dash [height, metres in front of the middle, half width]: the lit dashboard, it lights the cabin at night.
// line: how dark the panel gaps are (left out: 0.05, 1: not to be seen). spots: up to six patches of the second colour [right, up, back, size]. sway: soft parts { steer: metres the end bends in a turn, wave: [slow, fast] metres, speed: [slow, fast] of the wave, waves: how many }. shine: light behind paper and silk { slow, fast, burn, brake: added }, road: how much of it falls on the road.
// fit: where the things of the garage sit, metres, forward is +. Patterns: side [middle forward, height, size], top [middle forward, across, size], number [forward and height on the door, forward on the bonnet, size], twin [from, to: metres from the middle]. roof [height, forward, tilt, width]; tip [right, height, forward]: the foot of a flag.
// swirl: [r, g, b] of the wheels when they turn quickly (left out: the metal of the car).
// views: { tab: { phi, eye, ... } } other numbers than those of turntable.js for a tab of the garage (the koi's tail hides its plate from above).
import { lin, V3 } from './util.js';

export const CARS = {
  ember: {                                                       // orange, balanced
    file: 'ember.bin', lines: 'ember-lines.webp', drive: { top: 1.0, bend: 1.0, pull: 29, nerve: 5.2, side: 13, slide: { side: 15.5, nerve: 3.4, cost: [8, 2.8], hold: 1, tail: 0.10 }, tank: 0.44, push: 17, heft: 1 },
    paint: new V3(0.98, 0.082, 0.007), edge: new V3(0.333, 0.0115, 0.0014), paint2: new V3(0.02, 0.02, 0.022), stripe: [9, 9, 9, 9], trim: new V3(0.36, 0.375, 0.40), steel: 0, cabin: new V3(0.030, 0.032, 0.040), dash: [0.675, 0.505, 0.5], fit: { side: [0, 0.52], top: [0.05, 1.0], number: [0.16, 0.50, 1.62, 0.92], twin: [0.05, 0.22], roof: [1.085, -0.10, 0.0, 0.92], tip: [0.62, 0.86, -1.72] }, glass: 0.64, metal: 1, flake: 1, sound: 1,
  },
  kite: {                                                        // white with a blue stripe: small and quick on its feet
    file: 'kite.bin', lines: 'kite-lines.webp', drive: { top: 0.985, bend: 1.05, pull: 33, nerve: 7.4, side: 15.2, slide: { side: 17, nerve: 5.0, cost: [6, 1.7], hold: 0.82, tail: 0.02 }, tank: 0.58, push: 16, heft: 0.72, kind: 14 },
    paint: new V3(0.80, 0.83, 0.86), edge: new V3(0.30, 0.36, 0.50), paint2: new V3(0.012, 0.11, 0.62), stripe: [0.10, 0.36, 0.415, 0.445], trim: new V3(0.78, 0.80, 0.84), steel: 0.85, cabin: new V3(0.12, 0.045, 0.018), dash: [0.655, 0.265, 0.39], fit: { side: [0, 0.53, 0.80], top: [0, 0.86, 0.80], number: [0.02, 0.50, 1.18, 0.84], twin: [0.05, 0.20], roof: [1.165, -0.05, 0.0, 0.80], tip: [0.52, 0.82, -1.52] }, glass: 0.64, metal: 0.1, flake: 0.15, sound: 1.17,
  },
  basalt: {                                                      // black-green with copper: long, heavy, fastest
    file: 'basalt.bin', lines: 'basalt-lines.webp', drive: { top: 1.018, bend: 0.965, pull: 25.5, nerve: 4.1, side: 11.6, slide: { side: 14.2, nerve: 2.5, cost: [8.5, 3.0], hold: 1.16, tail: 0.24 }, tank: 0.33, push: 18.5, heft: 1.5 },
    paint: new V3(0.010, 0.050, 0.034), edge: new V3(0.004, 0.012, 0.016), paint2: new V3(0.62, 0.24, 0.10), stripe: [9, 9, 9, 9], trim: new V3(0.80, 0.36, 0.17), steel: 1, cabin: new V3(0.10, 0.040, 0.016), dash: [0.635, 0.065, 0.42], fit: { side: [0, 0.50, 1.04], top: [0.05, 1.05], number: [0.10, 0.36, 1.45, 0.62], twin: [0.06, 0.24], roof: [1.115, -0.30, 0.0, 0.94], tip: [0.66, 0.86, -1.84] }, glass: 0.64, metal: 1, flake: 1.7, sound: 0.84,
  },
  comet: {                                                        // a dream coupe of the fifties: soft, wide, slides for ever, two rockets in the tail
    file: 'cars/comet.bin', lines: 'cars/comet-lines.webp', drive: { top: 0.996, bend: 0.995, pull: 27, nerve: 4.3, side: 12.2, slide: { side: 15.0, nerve: 2.8, cost: [6.5, 2.2], hold: 1.12, tail: 0.28 }, tank: 0.40, push: 19.5, heft: 1.35 },
    paint: new V3(0.045, 0.40, 0.40), edge: new V3(0.010, 0.12, 0.20), paint2: new V3(0.80, 0.73, 0.58), stripe: [9, 9, 9, 9], trim: new V3(0.86, 0.87, 0.90), steel: 1, cabin: new V3(0.52, 0.17, 0.10), dash: [0.735, 0.497, 0.58], fit: { side: [0.15, 0.50, 1.04], top: [0.05, 1.0], number: [0.30, 0.40, 1.62, 0.62], twin: [0.09, 0.25], roof: [1.32, -0.26, 0.0, 1.0], tip: [0.30, 0.77, -1.90] }, metal: 0.55, flake: 1.1, sound: 0.78, glass: 0.52, cam: { dist: [0.25, 0.3], h: [0.05, 0.1] },
  },
  moss: {                                                         // a high rally car: loves sand, snow and puddles, slides without losing speed
    file: 'cars/moss.bin', lines: 'cars/moss-lines.webp', drive: { top: 0.985, bend: 1.02, pull: 34, nerve: 5.9, side: 13.6, slide: { side: 16.4, nerve: 4.0, cost: [5.5, 1.9], hold: 1.05, tail: 0.10 }, tank: 0.46, push: 15.5, heft: 1.1, loose: 0.75, kind: 5 },
    paint: new V3(0.085, 0.160, 0.018), edge: new V3(0.018, 0.055, 0.018), paint2: new V3(0.90, 0.17, 0.012), stripe: [9, 9, 9, 9], trim: new V3(0.72, 0.66, 0.52), steel: 1, cabin: new V3(0.035, 0.037, 0.042), dash: [0.84, 0.36, 0.45], fit: { side: [0.02, 0.60, 0.86], top: [0.05, 0.95, 0.86], number: [-0.13, 0.60, 1.42, 0.66], twin: [0.24, 0.36], roof: [1.462, -0.95, 0.0, 0.98], tip: [-0.52, 1.40, -1.05] }, glass: 0.66, metal: 0.05, flake: 0.2, sound: 1.08, cam: { dist: [0.1, 0.2], h: [0.2, 0.34] },
  },
  volt: {                                                         // an electric wedge: pulls like nothing else, one gear, a voice of its own; its battery makes long slides costly
    file: 'cars/volt.bin', lines: 'cars/volt-lines.webp', drive: { top: 1.004, bend: 1.012, pull: 42, nerve: 6.0, side: 13.6, slide: { side: 15.2, nerve: 3.8, cost: [9, 3.4], hold: 0.88, tail: 0.04 }, tank: 0.38, push: 14.5, heft: 1.25, gearless: true, kind: 6 },
    paint: new V3(0.60, 0.74, 0.012), edge: new V3(0.20, 0.36, 0.010), paint2: new V3(0.78, 0.80, 0.83), stripe: [9, 9, 9, 9], trim: new V3(0.60, 0.63, 0.68), steel: 1, cabin: new V3(0.32, 0.33, 0.37), dash: [0.66, 0.442, 0.52], fit: { side: [0, 0.48], top: [0.05, 1.0], number: [0.10, 0.44, 1.55, 0.80], twin: [0.06, 0.24], roof: [1.055, -0.28, 0.0, 0.92], tip: [0.66, 0.90, -1.70] }, glass: 0.62, metal: 0.05, flake: 0.4, sound: 1, engine: 'volt', flame: new V3(1.15, 0.5, 1.9),
  },
  duchess: {                                                      // sixteen pipes and a bonnet without end: the fastest, but every bend has to be planned
    file: 'cars/duchess.bin', lines: 'cars/duchess-lines.webp', drive: { top: 1.034, bend: 0.950, pull: 24, nerve: 3.9, side: 11.4, slide: { side: 15, nerve: 2.6, cost: [7, 2.4], hold: 1.24, tail: 0.24 }, tank: 0.35, push: 18.5, heft: 0.9 },
    paint: new V3(0.42, 0.010, 0.016), edge: new V3(0.10, 0.004, 0.020), paint2: new V3(0.80, 0.73, 0.58), stripe: [9, 9, 9, 9], trim: new V3(0.86, 0.60, 0.25), steel: 0, cabin: new V3(0.60, 0.26, 0.095), dash: [0.9, -0.42, 0.16], fit: { side: [0.25, 0.70, 0.92], top: [0.25, 0.42, 0.92], twin: [0.035, 0.105], tip: [0.10, 0.80, -1.86] }, metal: 0.35, flake: 0.6, sound: 0.7, cam: { dist: [0.1, 0.1], h: [0.0, 0.06] },
  },
  brick: {                                                        // a delivery van that should not be this fast: slow on its own, but its nitro is always ready
    file: 'cars/brick.bin', lines: 'cars/brick-lines.webp', drive: { top: 0.972, bend: 0.996, pull: 32, nerve: 6.4, side: 13.8, slide: { side: 15.6, nerve: 4.2, cost: [8, 2.8], hold: 0.95, tail: 0.06 }, tank: 0.56, push: 21, heft: 1.7, kind: 6 },
    paint: new V3(0.10, 0.30, 0.62), edge: new V3(0.02, 0.08, 0.26), paint2: new V3(0.82, 0.75, 0.60), stripe: [9, 9, 9, 9], trim: new V3(0.82, 0.75, 0.60), steel: 1, cabin: new V3(0.60, 0.36, 0.18), dash: [0.93, 0.68, 0.3], fit: { side: [0.02, 0.60, 0.80], top: [0.02, 0.92, 0.80], number: [0.36, 0.56, 1.36, 0.70], twin: [0.26, 0.36], roof: [1.555, 0.42, -0.12, 0.96], tip: [-0.56, 1.515, 0.30] }, glass: 0.66, metal: 0, flake: 0.1, sound: 1.3, cam: { dist: [0.35, 0.55], h: [0.45, 0.72] },
  },
  pip: {                                                          // a bubble with a key in its back: turns on a plate, always in a hurry, slow where the road is straight
    file: 'cars/pip.bin', lines: 'cars/pip-lines.webp', drive: { top: 0.976, bend: 1.066, pull: 36, nerve: 8.2, side: 15.8, slide: { side: 17.4, nerve: 5.6, cost: [6, 1.8], hold: 0.78, tail: 0.02 }, tank: 0.64, push: 18.5, heft: 0.5, half: 0.92, kind: 14 },
    paint: new V3(0.80, 0.22, 0.33), edge: new V3(0.36, 0.03, 0.12), paint2: new V3(0.84, 0.77, 0.62), stripe: [9, 9, 9, 9], trim: new V3(0.86, 0.60, 0.25), steel: 0, cabin: new V3(0.50, 0.20, 0.09), dash: [0.64, 0.64, 0.15], fit: { side: [0.02, 0.52, 0.52], top: [-0.05, 0.72, 0.52], number: [-0.10, 0.50, 0.90, 0.50], twin: [0.10, 0.20], roof: [1.313, -0.05, 0.0, 0.66], tip: [0.36, 1.085, -0.60] }, glass: 0.60, metal: 0, flake: 0, sound: 1.55, cam: { dist: [-0.55, -0.55], h: [-0.05, 0.12] },
  },
  otter: {                                                        // an open two-seater: light, honest, plays with every bend
    file: 'cars/otter.bin', lines: 'cars/otter-lines.webp', drive: { top: 0.984, bend: 1.036, pull: 31, nerve: 6.8, side: 14.6, slide: { side: 16.8, nerve: 4.6, cost: [5.5, 1.5], hold: 1.02, tail: 0.08 }, tank: 0.52, push: 16.5, heft: 0.75, half: 0.88, kind: 14 },
    paint: new V3(0.86, 0.44, 0.020), edge: new V3(0.50, 0.12, 0.004), paint2: new V3(0.86, 0.80, 0.68), stripe: [9, 9, 9, 9], trim: new V3(0.84, 0.85, 0.88), steel: 0, cabin: new V3(0.52, 0.21, 0.07), dash: [0.604, 0.312, 0.48], fit: { side: [0, 0.46, 0.74], top: [0, 0.80, 0.74], number: [0.04, 0.44, 1.02, 0.66], twin: [0.05, 0.19], roof: [0.80, -1.12, 0.05, 0.80], tip: [0.46, 0.83, -1.05] }, glass: 0.42, metal: 0, flake: 0, sound: 1.22, cam: { dist: [-0.2, -0.15], h: [0, 0.05] },
  },
  hauler: {                                                       // the cab of a racing truck: nothing pulls or pushes like it, nobody shoves it aside, and it needs its time to turn
    file: 'cars/hauler.bin', lines: 'cars/hauler-lines.webp', drive: { top: 0.962, bend: 0.973, pull: 44, nerve: 3.8, side: 12.0, slide: { side: 14.6, nerve: 2.6, cost: [7, 2.4], hold: 0.96, tail: 0.16 }, tank: 0.40, push: 23.5, heft: 3, kind: 5 },
    paint: new V3(0.115, 0.040, 0.46), edge: new V3(0.030, 0.010, 0.22), paint2: new V3(0.86, 0.80, 0.66), stripe: [9, 9, 9, 9], trim: new V3(0.84, 0.85, 0.88), steel: 1, cabin: new V3(0.44, 0.16, 0.07), dash: [1.255, 1.50, 0.80], fit: { side: [0.10, 0.92, 0.92], top: [0.60, 0.98, 0.92], number: [1.00, 0.95, 1.10, 0.90], twin: [0.10, 0.30], tip: [0.86, 2.10, 0.62] }, glass: 0.64, metal: 0.6, flake: 1.2, sound: 0.62, cam: { dist: [0.9, 1.25], h: [0.75, 1.05] },
  },
  zephyr: {                                                       // a long tail from long ago: the highest top speed of all, and the longest slides
    file: 'cars/zephyr.bin', lines: 'cars/zephyr-lines.webp', drive: { top: 1.042, bend: 0.944, pull: 24, nerve: 3.7, side: 11.4, slide: { side: 14.8, nerve: 2.4, cost: [6.5, 2.2], hold: 1.18, tail: 0.30 }, tank: 0.34, push: 18, heft: 1.05 },
    paint: new V3(0.235, 0.270, 0.330), edge: new V3(0.050, 0.070, 0.130), paint2: new V3(0.030, 0.085, 0.36), stripe: [9, 9, 9, 9], trim: new V3(0.86, 0.87, 0.90), steel: 1, cabin: new V3(0.48, 0.11, 0.05), dash: [0.66, 0.446, 0.42], fit: { side: [0.10, 0.50, 1.02], top: [0.10, 0.98, 1.02], number: [0.06, 0.42, 1.55, 0.72], twin: [0.11, 0.25], tip: [0.56, 0.80, -1.20] }, glass: 0.62, metal: 1, flake: 0.8, sound: 0.74, cam: { dist: [0.2, 0.25], h: [0.02, 0.1] },
  },
  koi: {                                                          // a fish: turns like one, light on its feet, and its tail swims along
    file: 'cars/koi.bin', lines: 'cars/koi-lines.webp', drive: { top: 0.998, bend: 1.001, pull: 30, nerve: 5.8, side: 14.0, slide: { side: 16.2, nerve: 3.6, cost: [6, 2.0], hold: 1.1, tail: 0.14 }, tank: 0.48, push: 17, heft: 0.95, half: 1.0 },
    paint: new V3(0.80, 0.76, 0.69), edge: new V3(0.62, 0.30, 0.16), paint2: new V3(0.92, 0.105, 0.006), stripe: [9, 9, 9, 9], trim: new V3(0.86, 0.58, 0.22), steel: 1, cabin: new V3(0.50, 0.30, 0.14), dash: [0.69, 0.634, 0.5], fit: { side: [0, 0.54, 1.0], top: [0, 0.95, 1.0], number: [0.10, 0.52, 1.62, 0.60], twin: [0.05, 0.20], tip: [0.50, 0.88, -1.30] }, glass: 0.56, metal: 0.55, flake: 0.9, sound: 1.05, cam: { dist: [0.55, 0.65], h: [0.08, 0.14] }, line: 0.42,
    spots: [[0.06, 0.80, -1.62, 0.40], [-0.42, 0.86, -0.86, 0.42], [0.52, 0.72, -0.34, 0.40], [-0.20, 1.02, 0.62, 0.46], [0.50, 0.66, 1.12, 0.36], [-0.30, 0.66, 1.66, 0.34]], sway: { steer: 0.40, wave: [0.070, 0.15], speed: [2.6, 9.0], waves: 2.4, quick: 4.5 }, views: { plate: { phi: [0], eye: 0.30 } }, shine: { slow: 0.55, fast: 1.5, brake: 0.7, burn: 1.2 },
  },
  kettle: {                                                       // a little house: slow to turn in, but its kettle is always on the boil: the nitro fills by itself in every slide and pushes hard
    file: 'cars/kettle.bin', lines: 'cars/kettle-lines.webp', drive: { top: 0.966, bend: 0.986, pull: 33, nerve: 5.6, side: 13.2, slide: { side: 15.4, nerve: 3.8, cost: [7.5, 2.6], hold: 0.96, tail: 0.10 }, tank: 0.60, push: 20.5, heft: 1.6, half: 1.0 },
    paint: new V3(0.20, 0.46, 0.27), edge: new V3(0.03, 0.17, 0.16), paint2: new V3(0.82, 0.73, 0.54), stripe: [9, 9, 9, 9], trim: new V3(0.86, 0.38, 0.17), steel: 1, cabin: new V3(0.36, 0.16, 0.06), dash: [0.965, 0.53, 0.3], fit: { side: [0.45, 1.165, 0.62], top: [0.2, 0.5, 0.62], number: [0.80, 1.165, 1.2, 0.4], twin: [0.10, 0.22], tip: [0.62, 1.83, -1.62] }, glass: 0.44, metal: 0, flake: 0, sound: 0.9, cam: { dist: [0.75, 0.95], h: [0.55, 0.85] },
    sway: { steer: -0.085, wave: [0.010, 0.030], speed: [2.0, 13], waves: 3.0, quick: 6 }, shine: { slow: 3.2, fast: 3.8 },
  },
  fathom: {                                                       // a boat for the bottom of the sea: heavy and calm, nothing pushes it off its line, water does not bother it, and its propeller pushes long
    file: 'cars/fathom.bin', lines: 'cars/fathom-lines.webp', drive: { top: 0.984, bend: 0.966, pull: 34, nerve: 4.6, side: 12.6, slide: { side: 15.0, nerve: 3.0, cost: [7, 2.4], hold: 1.05, tail: 0.18 }, tank: 0.40, push: 18.5, heft: 2.1, loose: 0.5 },
    paint: new V3(0.012, 0.050, 0.125), edge: new V3(0.004, 0.030, 0.060), paint2: new V3(0.74, 0.095, 0.016), stripe: [9, 9, 9, 9], trim: new V3(0.88, 0.58, 0.20), steel: 1, cabin: new V3(0.42, 0.18, 0.07), dash: [0.60, 1.485, 0.4], fit: { side: [-0.1, 0.82, 0.62], top: [-0.8, 0.5, 0.62], number: [-0.30, 0.70, 0.9, 0.4], twin: [0.06, 0.17], tip: [0.12, 1.60, -0.55] }, glass: 0.42, metal: 0.65, flake: 1.0, sound: 0.72, cam: { dist: [0.25, 0.35], h: [0.22, 0.34] },
    shine: { slow: 3.0, fast: 3.6 },
  },
  lampion: {                                                      // paper and light: hardly weighs anything, turns in at once and slides softly; everybody pushes it about
    file: 'cars/lampion.bin', lines: 'cars/lampion-lines.webp', drive: { top: 0.995, bend: 1.016, pull: 31, nerve: 6.4, side: 14.4, slide: { side: 16.6, nerve: 4.2, cost: [6.5, 1.8], hold: 1.12, tail: 0.12 }, tank: 0.54, push: 16, heft: 0.6, half: 1.0, kind: 5 },
    paint: new V3(0.86, 0.060, 0.014), edge: new V3(0.40, 0.014, 0.010), paint2: new V3(0.90, 0.66, 0.30), stripe: [9, 9, 9, 9], trim: new V3(0.90, 0.60, 0.20), steel: 1, cabin: new V3(0.36, 0.05, 0.03), dash: [0.80, 0.966, 0.4], fit: { side: [0, 0.9, 0.6], top: [0, 0.6, 0.6], twin: [0.05, 0.15], tip: [0.44, 1.20, -1.10] }, glass: 0.46, metal: 0, flake: 0, sound: 1.12, cam: { dist: [0.45, 0.6], h: [0.18, 0.28] },
    sway: { steer: -0.16, wave: [0.012, 0.034], speed: [2.2, 7.5], waves: 1, quick: 3.2 }, shine: { slow: 0.9, fast: 4.2, burn: 2.2, brake: -0.5, road: 0.24 },
  },
  scarab: {                                                       // a beetle: holds on to every bend like glue, but does not like to slide; with the nitro it opens its wing cases and spreads two shining wings
    file: 'cars/scarab.bin', lines: 'cars/scarab-lines.webp', drive: { top: 0.988, bend: 1.080, pull: 31, nerve: 7.0, side: 15.0, slide: { side: 14.4, nerve: 3.4, cost: [10, 4.2], hold: 0.70, tail: 0.0 }, tank: 0.36, push: 18, heft: 1.0, half: 1.0, kind: 14 },
    paint: new V3(0.003, 0.170, 0.060), edge: new V3(0.420, 0.016, 0.360), paint2: new V3(0.34, 0.012, 0.27), stripe: [9, 9, 9, 9], trim: new V3(0.92, 0.60, 0.20), steel: 1, cabin: new V3(0.36, 0.08, 0.18), dash: [0.80, 0.664, 0.5], fit: { side: [0.05, 0.70, 0.90], top: [-0.05, 0.98, 0.90], number: [0.36, 0.60, 1.30, 0.55], twin: [0.09, 0.22], roof: [1.262, 0.30, 0.10, 0.84], tip: [0.42, 1.205, 0.06] }, glass: 0.58, metal: 0.95, flake: 1.2, sound: 1.14, cam: { dist: [0.15, 0.2], h: [0.08, 0.14] },
    sway: { steer: -0.10, wave: [0.004, 0.012], speed: [3, 17], waves: 2, quick: 6 }, shine: { slow: 0.25, fast: 0.6, burn: 2.6 }, views: { flame: { phi: [0.42, -0.42], x: 0, y: 0.72, z: 0.9, eye: 1.35, wide: 4.7, tall: 2.5 } },
  },
  saucer: {                                                       // a teacup of the midnight fair: slides for its life, and after a long slide it turns once round itself without losing its way
    file: 'cars/saucer.bin', lines: 'cars/saucer-lines.webp', drive: { top: 0.982, bend: 1.000, pull: 31, nerve: 5.8, side: 14.0, slide: { side: 17.0, nerve: 4.4, cost: [4.5, 1.2], hold: 1.16, tail: 0.22 }, tank: 0.56, push: 16.5, heft: 0.8, half: 1.05, kind: 9 },
    paint: new V3(0.84, 0.77, 0.63), edge: new V3(0.52, 0.32, 0.30), paint2: new V3(0.52, 0.012, 0.115), stripe: [9, 9, 9, 9], trim: new V3(0.92, 0.62, 0.22), steel: 1, cabin: new V3(0.035, 0.045, 0.22), dash: [1.19, 0.04, 0.12], fit: { side: [0.04, 1.10, 0.74], top: [0, 0.62, 0.62], number: [0.04, 1.12, 0.9, 0.62], twin: [0.09, 0.22], tip: [0.66, 0.655, -0.66] }, glass: 0.40, metal: 0, flake: 0, sound: 1.3, cam: { dist: [0.1, 0.2], h: [0.22, 0.40] },
    sway: { steer: -0.12, wave: [0.010, 0.030], speed: [2.0, 9.0], waves: 1, quick: 4 }, swirl: [0.300, 0.110, 0.120],
  },
  clover: {                                                       // a small old tractor with an enormous heart: takes its time off the line, but no sand, snow or mud slows it down, and nobody pushes it aside
    file: 'cars/clover.bin', lines: 'cars/clover-lines.webp', drive: { top: 1.004, bend: 1.003, pull: 18, nerve: 5.0, side: 13.0, slide: { side: 15.2, nerve: 3.4, cost: [7, 2.2], hold: 1.0, tail: 0.12 }, tank: 0.48, push: 21, heft: 2.4, loose: 1, half: 1.0, kind: 7 },
    paint: new V3(0.115, 0.400, 0.075), edge: new V3(0.020, 0.160, 0.060), paint2: new V3(0.85, 0.77, 0.60), stripe: [9, 9, 9, 9], trim: new V3(0.88, 0.42, 0.19), steel: 1, cabin: new V3(0.42, 0.16, 0.055), dash: [1.07, -0.23, 0.2], fit: { side: [0.45, 0.92, 0.62], top: [-0.75, 1.33, 0.52], twin: [0.70, 0.90], tip: [-0.80, 1.285, -0.70] }, glass: 0.36, metal: 0, flake: 0, sound: 0.68, cam: { dist: [0.25, 0.35], h: [0.30, 0.46] },
    sway: { steer: -0.07, wave: [0.006, 0.020], speed: [2.2, 12.0], waves: 2, quick: 5 }, shine: { slow: 1.7, fast: 2.6, burn: 1.6 }, swirl: [0.105, 0.225, 0.060],
  },
  booster: {                                                      // three wheels and a rocket: nothing is faster where the road is straight, nothing is harder to hold where it bends; its flame is twice as long
    file: 'cars/booster.bin', lines: 'cars/booster-lines.webp', drive: { top: 1.050, bend: 0.917, pull: 25, nerve: 3.7, side: 11.3, slide: { side: 14.4, nerve: 2.45, cost: [8.5, 3.4], hold: 1.20, tail: 0.24 }, tank: 0.33, push: 20.5, heft: 1.1, half: 1.04, kind: 12 },
    paint: new V3(0.47, 0.49, 0.53), edge: new V3(0.12, 0.14, 0.22), paint2: new V3(0.84, 0.060, 0.008), stripe: [9, 9, 9, 9], trim: new V3(0.90, 0.56, 0.22), steel: 0.35, cabin: new V3(0.46, 0.12, 0.03), dash: [0.925, 0.668, 0.2], fit: { side: [0.10, 0.70, 1.02], top: [0.10, 0.70, 1.02], number: [-0.05, 0.70, 1.20, 0.62], twin: [0.07, 0.16], tip: [0.25, 0.965, -0.42] }, glass: 0.42, metal: 0.9, flake: 0.5, sound: 0.82, flame: new V3(1.75, 1.05, 0.62), cam: { dist: [0.55, 0.7], h: [0.10, 0.18] },
  },
};
/** Ghosts store a car as its place in this list: add new cars at the end, never change the order. */
export const CAR_IDS = Object.keys(CARS);

/** The five others, last on the grid first. pace: share of the road's pace on straights; bends: the same in bends; early / late: extra in the first third and in the last quarter; nitro: how often it burns.
 *  habit: what you will know it by. tint: paint, close to the colour of its name in the cup (menus.js), but darker than the player's car. Each also has a mark of its own on the shared body: car_marks.py. */
export const RIVALS = [
  { habit: 'sprinter', pace: 0.935, bends: 0.925, early: 0.050, late: -0.010, nitro: 0.10, tint: lin('#2352bd', 0.80) },       // off the line like a shot, then runs out of breath
  { habit: 'blocker', pace: 0.962, bends: 0.940, early: 0.010, late: 0.000, nitro: 0.12, tint: lin('#0f7f74', 0.75) },         // slides in front of you, three times at most
  { habit: 'brave', pace: 0.962, bends: 1.045, early: 0.000, late: 0.000, nitro: 0.12, tint: lin('#5c2bb0', 0.80) },           // throws it into every bend
  { habit: 'nervous', pace: 1.002, bends: 1.002, early: 0.010, late: 0.000, nitro: 0.20, tint: lin('#646b82', 0.70) },         // quick, until you sit in its mirrors
  { habit: 'leader', pace: 1.004, bends: 1.012, early: 0.030, late: -0.012, nitro: 0.30, tint: lin('#b81f70', 0.75) },        // clean, takes the short cut, burns nitro where it counts
];
