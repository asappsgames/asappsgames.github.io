// The light has weight: every mirror it lands on gives a soft tone, one step higher with every mirror on its way, so a long way of light is a small melody and a solved puzzle ends in a chord.
// Made of two sounds of the game: the glass of the beam's hum, short, and the bell of a lamp, very quiet. Both are played on the notes of the music (D major; on the isle, whose music begins in minor, a scale without a third).
/** The bell in lamp.mp3 rings 48 cents above D; this brings it down to the music. */
export const BELL = 0.973;
const WAY = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3, 2, 9 / 4, 5 / 2, 3], OPEN = [1, 9 / 8, 4 / 3, 3 / 2, 2, 9 / 4, 8 / 3, 3, 4], CHORD = [[0.5, -0.35], [0.75, 0.3], [1, 0], [1.25, -0.2], [1.5, 0.35]];

export function makeTones(sound) {
  let clock = 0, wait = [], ringing = [];                                            // wait: [when, how to play]. ringing: [when to let go, voice, how long it fades]
  function strike(rate, volume, pan, fade) { ringing.push([clock + 0.07, sound.play('hum', { volume, rate, pan, loop: true, fadeIn: 0.03 }), fade]); sound.play('lamp', { volume: volume * 0.4, rate: rate * 2 * BELL, pan }); }
  return {
    /** Light lands on a mirror. steps: how many pieces it has met before. */
    land(steps, pan, minor, volume = 0.28, after = 0) { const scale = minor ? OPEN : WAY; wait.push([clock + after, [scale[Math.min(steps, scale.length - 1)] / 2, volume * 0.94 ** steps, pan, 1.1]]); },
    /** All lamps burn, and the flash is home. */
    chord(after) { CHORD.forEach(([rate, pan], i) => wait.push([clock + after + i * 0.055, [rate, 0.24 - 0.022 * i, pan, 3.2]])); },
    update(dt) {
      clock += dt; for (let i = wait.length - 1; i >= 0; i--) if (wait[i][0] <= clock) { strike(...wait[i][1]); wait.splice(i, 1); }
      for (let i = ringing.length - 1; i >= 0; i--) if (ringing[i][0] <= clock) { ringing[i][1]?.stop(ringing[i][2]); ringing.splice(i, 1); }
    },
    /** Nothing that was still to come is played any more. */
    hush() { wait.length = 0; for (const [, voice] of ringing) voice?.stop(0.3); ringing.length = 0; },
  };
}
