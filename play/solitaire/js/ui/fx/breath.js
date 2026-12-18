/**
 * "The Held Breath" — the app's HeldBreathVignette (lib/ui/widgets/
 * held_breath.dart) and startHeldBreath (game_scene_mixin.dart): the beat
 * between the winning card and the celebration. A vignette closes in on the
 * won board over the first third, holds, and releases just before the
 * celebration arrives, so the two never fight for the same frame.
 *
 * Timing: 1150 ms × the animation-speed setting's duration scale. Under
 * Reduce Motion the beat still exists but nothing animates: a static dim for
 * 400 ms (not speed-scaled), as in the app.
 */

const BEAT_MS = 1150, STILL_MS = 400;

/**
 * Holds the won board for a beat. Resolves true when the celebration should
 * start, false if aborted (the vignette is gone either way).
 * @param {HTMLElement} stageEl the positioned stage element
 * @param {{ reduceMotion?: boolean, scale?: number, zIndex?: number, signal?: AbortSignal }} [opts]
 *   scale: the app's animationDurationScale (1.5 Slow, 1 Normal, 0.55 Fast);
 *   zIndex: over the table, HUD and toolbar (default 30).
 * @returns {Promise<boolean>}
 */
export function heldBreath(stageEl, opts = {}) {
  const still = opts.reduceMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ms = still ? STILL_MS : Math.round(BEAT_MS * (opts.scale ?? 1));
  if (opts.signal?.aborted) return Promise.resolve(false);
  const el = document.createElement('div');
  el.className = 'fx-held-breath';
  el.setAttribute('aria-hidden', 'true');
  // Flutter's RadialGradient radius 1.0 is the box's shortest side
  const r = Math.max(1, Math.min(stageEl.clientWidth, stageEl.clientHeight));
  const [mid, edge] = still ? [0.25, 0.55] : [0.35, 1];
  Object.assign(el.style, {
    position: 'absolute',
    inset: '0',
    pointerEvents: 'none',
    zIndex: String(opts.zIndex ?? 30),
    background: `radial-gradient(circle ${r}px at 50% 50%, rgba(0,0,0,0) 0, rgba(0,0,0,${mid}) ${0.55 * r}px, rgba(0,0,0,${edge}) ${r}px)`,
    opacity: still ? '1' : '0',
    willChange: still ? '' : 'opacity',
  });
  stageEl.appendChild(el);
  let anim = null;
  if (!still && el.animate) {
    // the darkness d is the gradient's alpha scale: 0 → .82 over 32 %
    // (emphasized decelerate), hold to 86 %, release to 0 (ease-in)
    anim = el.animate(
      [
        { opacity: 0, offset: 0, easing: 'cubic-bezier(.05,.7,.1,1)' },
        { opacity: 0.82, offset: 0.32, easing: 'linear' },
        { opacity: 0.82, offset: 0.86, easing: 'cubic-bezier(.42,0,1,1)' },
        { opacity: 0, offset: 1 },
      ],
      { duration: ms, fill: 'forwards' },
    );
  }
  return new Promise((resolve) => {
    let timer = 0;
    const end = (ok) => {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
      anim?.cancel();
      el.remove();
      resolve(ok);
    };
    const onAbort = () => end(false);
    opts.signal?.addEventListener('abort', onAbort, { once: true });
    timer = setTimeout(() => end(true), ms);
  });
}
