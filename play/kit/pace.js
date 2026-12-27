// Is the picture too slow for this machine? One answer per frame: true (draw something simpler), 'back' (undo the last four steps) or false.
// It looks at stretches of two seconds: two slow ones in a row, or one very slow one, are a steady problem; a short hiccup is not.
// When four steps have not made the frames come faster, the picture was not the reason: a phone that saves power shows 30 a second whatever we draw. Then the steps are undone, and only frames that are clearly slower than that count from then on.
const SLOW = 0.021, VERY_SLOW = 0.045, STRETCH = 2, REST = 2.5; // seconds
export function createPace() {
  let time = 0, frames = 0, late = 0, sum = 0, points = 0, rest = REST, tries = 0, before = 0, normal = 0;
  const forget = () => { time = frames = late = sum = 0; };
  /** seconds since the last frame */
  function judge(seconds) {
    if (seconds > 0.25) return false; // the page was hidden
    if (rest > 0) { rest -= seconds; return false; }
    time += seconds; sum += seconds; frames++;
    if (seconds > SLOW) late++;
    if (time < STRETCH) return false;
    const mean = sum / frames, slow = late / frames > 0.3 && mean > normal * 1.25;
    forget();
    if (!slow) { points = tries = 0; return false; }
    if (tries && mean < before * 0.93) { tries = 1; before = mean; } // the last step helped
    if (tries >= 4) { tries = points = 0; normal = mean; return 'back'; }
    points += mean > VERY_SLOW || tries ? 2 : 1;
    if (points < 2) return false;
    points = 0; rest = 0.5;
    if (!tries++) before = mean;
    return true;
  }
  /** after a load, a pause or a change of size: start again with patience */
  judge.calm = () => { forget(); points = tries = 0; rest = REST; };
  return judge;
}
