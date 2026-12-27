// What the game asks to hear. The files are made from this list; the game calls them as if they existed.
// Everything that carries a note is in D major, so lamps, beam and music always agree.
import { FROZEN_SOUNDS } from './frozen-sounds.js';
import { LAGOON_SOUNDS } from './lagoon-sounds.js';
import { SKY_SOUNDS } from './sky-sounds.js';
import { DEEP_SOUNDS } from './deep-sounds.js';
import { GROTTO_SOUNDS } from './grotto-sounds.js';
export const SOUNDS = {
  ...FROZEN_SOUNDS,
  ...LAGOON_SOUNDS,
  ...SKY_SOUNDS,
  ...DEEP_SOUNDS,
  ...GROTTO_SOUNDS,
  harbour: { seconds: 20, loop: true, prompt: 'Calm night harbour ambience, seamless loop: soft small waves lapping against stone and wooden posts close by, one or two gentle creaks of a moored rowing boat, a single far-away buoy bell ringing twice, very light night air. Wide, quiet, peaceful. No wind gusts, no birds, no voices, no engine, no music.' },
  ratchet: { seconds: 0.7, prompt: 'One satisfying turn of a heavy old brass mechanism, close up: a crisp deep metallic click, three very fast ratchet teeth of a well-oiled gear, then a solid soft clunk as it drops into its notch, with a tiny warm brass ring at the end. Starts instantly, dry, precise, no squeak, no music.' },
  hum: { seconds: 10, loop: true, prompt: 'Steady glassy hum of a beam of light, seamless loop: like a wet finger on the rim of a crystal glass, a pure soft D4 tone with a faint octave above and slow gentle shimmer. Constant level, warm and calm, no attack, no melody, no buzz, no electricity.' },
  prism: { seconds: 2.2, prompt: 'Light splitting inside a crystal prism: a quick bright upward shimmer of tiny glass chimes in D major, delicate and sparkling, with a soft airy tail. Magical but small and gentle, no melody, no boom.' },
  lamp: { seconds: 2.6, prompt: 'An old harbour lamp wakes: a soft puff of flame catching behind glass, then one warm round bell-like note on D4, like a felt mallet on a glass bowl, blooming and fading slowly. Cosy, golden, clear start, no melody, no harshness.' },
  window: { seconds: 0.35, prompt: 'One tiny soft tick of a small cottage lantern being lit: a light wooden and glass tick with a very short warm marimba-like tone on D5. Very short, dry, gentle, no reverb tail.' },
  lanterns: { seconds: 3.5, prompt: 'Several paper lanterns let go into still night air: soft rustle of thin paper, then a slow warm airy whoosh that rises gently and fades away upward. Tender, light, no fire crackle, no voices, no music.' },
  surface: { seconds: 3.2, prompt: 'A great gentle whale breaks the surface of calm water some distance away at night: a deep slow swell of water, a broad soft splash, then water streaming and dripping off its back. Heavy but peaceful, slightly far, no thunder, no impact boom, no animal voice, no music.' },
  whale: { seconds: 5, prompt: 'One deep gentle whale call at night, friendly and slow: a low warm moan that glides up a little and settles down again, with a long soft echo across open water. Soothing and full of wonder, not sad, not scary, no other sounds.' },
  swell: { seconds: 7, prompt: 'Closing orchestral swell in D major without drums: soft warm strings and a few glass bells rise slowly for about three seconds to a tender glowing peak, then resolve and fade to silence. Happy, moved, peaceful, no brass fanfare, no cymbal crash, no voices.' },
  music: { seconds: 60, loop: true, music: true, prompt: 'Instrumental, calm and curious night music for a cosy light puzzle by the sea, D major, about 72 beats per minute, seamless 60 second loop. A delicate music box carries a simple wondering melody with plenty of silence between phrases, over soft warm strings, a few low felt piano notes and quiet harp. Gentle, hopeful, a little magical. No drums, no vocals, no sudden changes, no big ending.' },
  rise: { seconds: 3, prompt: 'Several mossy boulders rise slowly out of calm harbour water at night: a soft swelling rush of water, then drops and thin streams running off stone back into the sea. Gentle and magical, no impact, no thunder, no voices, no music.' },
  hint: { seconds: 1.6, prompt: 'A small helpful sparkle: three very soft glass chimes rising in D major, D5 F sharp 5 A5, close together, airy and warm with a short tail. Quiet, kind, no melody beyond the three notes.' },
  // Ember isle
  ember: { seconds: 18, loop: true, set: 'isle', prompt: 'Calm volcanic island at night, seamless loop: a very low distant rumble that rises and falls softly, slow thick lava creeping with small glassy crackles, a faint hiss of steam now and then, warm still air. Deep, wide, peaceful, no explosions, no wind gusts, no voices, no music.' },
  'gate-open': { seconds: 2.2, set: 'isle', prompt: 'A small round stone gate opens like a flower: six heavy basalt petals grind apart and fold back with a deep smooth stone rumble, then settle with one soft low thud, and a warm golden shimmer rings out in D major. Satisfying, not loud, no melody.' },
  'gate-shut': { seconds: 1.4, set: 'isle', prompt: 'Six heavy stone petals close together: a short smooth grinding of basalt, then a solid deep clunk as they meet. Close, dry, calm, no ring, no music.' },
  vent: { seconds: 1.6, set: 'isle', prompt: 'A tiny volcanic vent breathes out: one soft puff of steam with a few small crackling sparks. Short, gentle, close, no boom, no music.' },
  glass: { seconds: 4, set: 'isle', prompt: 'Many small glass balloons lift off softly into warm night air: delicate glass touching glass, a slow rising shimmer of chimes in D major, a breath of air. Tender and bright, no melody, no breaking glass, no voices.' },
  rumble: { seconds: 5, set: 'isle', prompt: 'A volcano slowly draws a deep breath: a very low rumble that swells for four seconds with trembling stones, and then suddenly stops into complete silence. Full of expectation, no explosion, no music.' },
  blow: { seconds: 5, set: 'isle', prompt: 'A giant gently blows an enormous soap bubble: a long soft round breath of air that opens into a wobbling glassy hum and a shower of light bright chimes in D major. Funny, tender, full of wonder, no explosion, no voice, no drums.' },
  bubble: { seconds: 0.8, set: 'isle', prompt: 'One soap bubble bursts softly: a tiny wet pop and a very short high glassy chime on A5. Delicate, clean, no echo.' },
  'music-isle': { seconds: 60, loop: true, music: true, set: 'isle', prompt: 'Instrumental, warm and mysterious night music for a cosy light puzzle on a volcanic island of glassblowers, D minor turning to D major, about 66 beats per minute, seamless 60 second loop. A glass harmonica and soft marimba carry a slow curious melody with much silence, over a deep warm bowed bass, a low hand drum that is barely there and quiet harp. Glowing, patient, a little magical. No vocals, no sudden changes, no big ending.' },
  // the night tide of Ember isle
  hotwind: { seconds: 14, loop: true, set: 'isle-night', prompt: 'Hot night wind on a volcanic island, seamless loop: broad dry gusts that swell and fall, thousands of tiny glowing embers ticking and crackling as they fly past, a deep slow lava rumble far below. Powerful but not frightening, no explosions, no thunder, no voices, no music.' },
  static: { seconds: 4, set: 'isle-night', prompt: 'Lightning inside a far volcanic cloud: a soft dry electric crackle that runs upwards, and after a moment one long low roll of distant thunder that fades away. Far, rounded, calm, no sharp crack, no rain, no music.' },
  drizzle: { seconds: 12, loop: true, set: 'isle-night', prompt: 'Warm gentle rain on glass and wet black sand, seamless loop: many fine drops, some of them ringing on glass like tiny bells, soft hiss of steam. Tender and fresh, no thunder, no wind, no voices, no music.' },
  glaze: { seconds: 7, set: 'isle-night', prompt: 'Flowing lava turns into coloured glass: a long hiss of steam, then a wave of delicate crystalline cracking and ringing that spreads outward from left to right and ends in a wide shimmering glass chord in D major. Full of wonder, no breaking glass, no boom, no voices.' },
  // only in the night tide
  gale: { seconds: 14, loop: true, set: 'harbour-night', prompt: 'Strong sea wind over a small harbour at night, seamless loop: wide deep gusts that swell and fall, rigging that ticks softly against a mast, choppy waves slapping on stone, a low hum in the ropes. Powerful but not frightening, no thunder, no rain on a roof, no voices, no music.' },
  thunder: { seconds: 6, set: 'harbour-night', prompt: 'Very far thunder over the open sea at night: one long low soft roll that wanders from left to right and fades away slowly. Deep, distant, calm, no crack, no close strike, no rain, no music.' },
};
/** Playback rates: steps of the D major scale. The hum of the beam climbs one with every mirror that the light has reached. */
export const BEAM_NOTES = [1, 1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2], LAMP_NOTES = [1, 5 / 4, 3 / 2, 2];
