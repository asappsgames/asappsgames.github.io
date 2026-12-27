// What the drowned valley needs to hear (set 'valley'). Same form as SOUNDS in game.js; the lead makes the files. Until a file is there the nearest sound of the storm fjord or of the canyon speaks for it, faster or slower (SPARE).
export const SOUNDS = {
  'music-valley': { seconds: 78, loop: true, music: true, set: 'valley', prompt: 'Instrumental adventure score for a drowned mountain village: still and strange at first, glass harmonica and slow harp over a warm low string bed, a far alphorn answers itself across the water, a small village bell in the harmony; then a steady determined pulse of low plucked strings and frame drum grows under it, brass rises like the lake, 76 beats per minute, no vocals' },
  'valley-rain': { seconds: 14, loop: true, set: 'valley', prompt: 'Steady soft rain on a wide perfectly still lake between high mountains, heard from a ledge above it: thousands of fine drops, a few near drips from fir twigs, far quiet waterfall, no wind, no thunder, seamless loop' },
  'valley-night': { seconds: 14, loop: true, set: 'valley', prompt: 'Blue hour at a still mountain lake: tiny waves lap at stones, soft crickets on far meadows, two distant cow bells, once a fish jumps, calm and wide, seamless loop' },
  'valley-peck': { seconds: 0.7, set: 'valley', prompt: 'One blow of a big iron beak on a stone dam far away: hard dry knock, stone chips, short echo from a wall of masonry' },
  'valley-lever': { seconds: 2.6, set: 'valley', prompt: 'Heavy iron wheel on a dam spins with quick ratchet clicks, then a sluice gate drops shut in its groove: deep iron boom through water' },
  'valley-gush': { seconds: 6.0, set: 'valley', prompt: 'Sluice gate of a great dam is torn open: a thick jet of water shoots out with a deep roar, then steady rushing that slowly moves away' },
  'valley-toad': { seconds: 1.6, set: 'valley', prompt: 'Croak of a giant clockwork toad: low rubbery double croak made with metal bellows, a little comic, wet, one breath' },
  'valley-auger': { seconds: 8, loop: true, set: 'valley', prompt: 'Huge steam ship with a giant drill at its bow passes on a quiet lake: slow heavy paddle beat, deep engine, grinding iron spiral turning, water hissing along two hulls, medium distance, seamless loop' },
  'valley-aground': { seconds: 5.0, set: 'valley', prompt: 'Iron ship runs aground at speed on tiled roofs under shallow water: tiles crack in a long rattle, hull screeches and groans, tips forward and settles with one deep thud' },
  'valley-over': { seconds: 10, set: 'valley', prompt: 'A whole lake pours over the crest of a high dam and takes an iron ship with it: roar grows, metal scrapes over stone, then a long fall away into a deep misty gorge, very far heavy crash at the end' },
  'valley-arm': { seconds: 4.0, set: 'valley', prompt: 'Giant iron tentacle rises out of a still lake: big swirl of water, streaming drops, many links rattle one after the other, a questioning low organ-like moan' },
  'valley-moan': { seconds: 5.0, set: 'valley', prompt: 'Cry of a mechanical kraken: like a whale and a broken church organ together, deep, sad and angry, sinks under water at the end' },
  'valley-beads': { seconds: 3.4, set: 'valley', prompt: 'String of huge iron beads falls apart: a sharp clank, then a dozen heavy links drop into a lake one after the other, faster and faster, splashes and ringing metal' },
  'valley-ink': { seconds: 2.8, set: 'valley', prompt: 'Big underwater squirt and a swarm of large bubbles that rise and burst at the surface of a quiet lake, muffled, dark' },
  'valley-thunder': { seconds: 7.0, set: 'valley', prompt: 'Thunder far behind mountains, no crack: one long soft low roll that wanders along the valley and dies away over water' },
  'valley-bell': { seconds: 7.0, set: 'valley', prompt: 'Old bronze church bell of a village tower struck once, heard across still water between mountains: warm deep stroke, long humming tail, soft echo' },
};
/** own name: [who speaks for it, how much faster, how much louder] */
const SPARE = {
  'music-valley': ['music-fjord'], 'valley-rain': ['fjord-storm', 1, 0.75], 'valley-night': ['fjord-storm', 0.8, 0.22], 'valley-peck': ['clang', 0.85], 'valley-lever': ['groan', 1.35], 'valley-gush': ['wave', 0.9], 'valley-toad': ['groan', 1.75], 'valley-auger': ['rotor', 0.42, 0.8],
  'valley-aground': ['crash', 0.7], 'valley-over': ['fjord-fall', 0.9], 'valley-arm': ['fjord-roar', 1.25, 0.8], 'valley-moan': ['fjord-roar', 0.75], 'valley-beads': ['cable', 0.85], 'valley-ink': ['fjord-steam', 0.8], 'valley-bell': ['bell', 0.55], 'valley-thunder': ['fjord-rumble', 0.9],
};
export function createVoice(G) {
  const info = () => G.ctx.sound.info || {}, own = Object.values(info()).some((s) => s.set === 'valley');
  G.ctx.sound.need?.(own ? 'valley' : 'fjord');
  const who = (n) => info()[n] ? [n, 1, 1] : SPARE[n] || [n, 1, 1];
  return {
    /** once. o: volume, rate, delay, pan */
    say(name, o = {}) { const [n, r = 1, v = 1] = who(name); return G.play(n, { ...o, rate: (o.rate || 1) * r, volume: Math.min(1, (o.volume ?? 1) * v) }); },
    /** for sounds() of a mission: { name: [volume, rate, pan] } */
    loops(list) { const out = {}; for (const k in list) { const [n, r = 1, v = 1] = who(k), [vol, rate = 1, pan = 0] = list[k]; if (info()[n] || !info()[k]) out[n] = [vol * v, rate * r, pan]; } if (out['music-fjord'] || out['music-valley']) out.music = [0]; return out; },
  };
}
