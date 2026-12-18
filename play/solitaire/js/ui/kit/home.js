/**
 * Home (board pick 1A; the app's more_games_screen.dart + velvet_home.dart, without the
 * level ring, coins, TriPeaks and the Premium / Collection / Awards bar): the candle-lit
 * card room, "Solitaire" in gold foil over the suit rule, today's Daily Challenges as three
 * medallions (crowned once won), and the three games: Klondike featured, then FreeCell
 * and Spider (the app's order). Phones stack it; a wide stage puts the title and the
 * dailies beside the games (the app's tablet-landscape Home).
 */
import { h, ART, pressable, feedback, t, watchSize, reduced, mediumDate, fitSize, textWidth, bodyFont } from './core.js';
import { emblem, foil, gameName, panel, suitRule } from './controls.js';

const SUB = { klondike: 'solitaireSubtitle', freecell: 'freecellSubtitle', spider: 'spiderSubtitle' };
const DAILY_ORDER = ['klondike', 'freecell', 'spider'];

/** Gold dust drifting up through the candlelight for 20 s, then fading out (_MotesPainter). */
function motes(canvas, count = 10) {
  const ctx = canvas.getContext('2d');
  const start = performance.now();
  const AMBIENT = 20000;
  const FADE = 1500;
  let raf = 0;
  const frame = (now) => {
    const ms = now - start;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth, hgt = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(hgt * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(hgt * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, hgt);
    const fadeOut = ms <= AMBIENT ? 1 : Math.max(0, 1 - (ms - AMBIENT) / FADE);
    if (fadeOut <= 0) return;
    const sx = w / 390;
    const band = Math.min(600 * sx, hgt - 140 * sx);
    for (let i = 0; i < count; i++) {
      const period = 7000 + i * 900;
      const local = ms - i * 700;
      if (local < 0) continue;
      const tt = (local % period) / period;
      const x0 = (30 + ((i * 73) % 330)) * sx;
      const y0 = Math.max(120 * sx, 40) + (((i * 131) % 600) / 600) * band;
      const x = x0 + (i % 2 ? 1 : -1) * 14 * tt * sx;
      const y = y0 - 90 * tt * sx;
      let a = tt < 0.3 ? (0.85 * tt) / 0.3 : tt < 0.7 ? 0.85 - (0.35 * (tt - 0.3)) / 0.4 : 0.5 * (1 - (tt - 0.7) / 0.3);
      a *= Math.min(1, Math.max(0, y / 24)) * fadeOut;
      if (a <= 0) continue;
      ctx.shadowColor = `rgba(244,224,168,${0.7 * a})`;
      ctx.shadowBlur = 6;
      ctx.fillStyle = `rgba(244,224,168,${0.7 * a})`;
      ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = `rgba(244,224,168,${a})`;
      ctx.beginPath(); ctx.arc(x, y, 1.5, 0, Math.PI * 2); ctx.fill();
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

/**
 * Home.
 * @param {HTMLElement} parent the stage
 * @param {{date?: Date, dailies?: Record<'klondike'|'freecell'|'spider', {done: boolean}>}} data
 *   date: today (the panel's note, formatted like the app's formatMediumDate)
 * @param {{onGame?: (game) => void, onDaily?: (game) => void, onFeedback?: Function}} cb
 * @returns {{ el, update(data), destroy() }}
 */
export function createHome(parent, data = {}, cb = {}) {
  const still = reduced(parent);
  const room = h('div.kv-room');
  const candle = h(`div.kv-candle${still ? '' : '.kv-flicker'}`);
  const canvas = still ? null : h('canvas.kv-motes', { 'aria-hidden': 'true' });
  const col = h('div.kv-home-col');
  const scroll = h('div.kv-home-scroll', {}, col);
  const el = h(`div.kv-home${still ? '.kv-still' : ''}`, {}, room, h('div.kv-roomband'), candle, canvas, scroll);
  parent.append(el);
  const stopMotes = canvas ? motes(canvas) : () => {};
  let cur = { date: new Date(), dailies: {}, ...data };
  let m = null;
  let built = false;
  let medEls = {};
  let noteEl = null;

  const title = () => {
    const eyebrow = h('div.kv-eyebrow', { text: t('homeEyebrow') });
    const word = foil(t('homeWordmark'), { size: 62, tag: 'h1', sheen: true });
    word.style.margin = '4px 0 0'; // SizedBox(height: 4) under the eyebrow
    const box = h('div.kv-home-title', {}, eyebrow, word, suitRule(250));
    box._kv = { eyebrow, word };
    return box;
  };
  const dailies = () => {
    noteEl = h('span.kv-dpanel-note');
    const meds = h('div.kv-meds');
    medEls = {};
    for (const g of DAILY_ORDER) {
      const disc = h('span.kv-med-disc', {}, emblem(g, 30));
      const b = h('button.kv-btn.kv-med', { type: 'button' }, disc, h('span.kv-med-name', { text: gameName(g), 'aria-hidden': 'true' }));
      pressable(b, { onTap: () => { feedback(cb); cb.onDaily?.(g); } });
      medEls[g] = { b, disc };
      meds.append(b);
    }
    return panel('kv-dpanel', h('div.kv-dpanel-head', {}, h('h2.kv-dpanel-title', { text: t('dailyChallenges') }), noteEl), meds);
  };
  const tile = (g, featured) => {
    const word = foil(gameName(g), { size: featured ? 29 : 23, sheen: featured, period: 11000 });
    const sub = h('span.kv-tile-sub', { text: t(SUB[g]) });
    const b = h(`button.kv-btn.kv-panel.kv-tile${featured ? '.kv-feat' : ''}`, { type: 'button', 'aria-label': `${gameName(g)}, ${t(SUB[g])}` },
      emblem(g, featured ? 62 : 50), h('span.kv-tile-texts', { 'aria-hidden': 'true' }, word, sub));
    pressable(b, { onTap: () => { feedback(cb); cb.onGame?.(g); } });
    b._kv = { word, featured, sub };
    return b;
  };
  /**
   * _TileSubtitle: the half tiles' line wraps to two lines at spaces; a word wider than the
   * tile (Finnish "Hämähäkkipasianssi") shrinks the line just enough to keep that word whole;
   * the featured tile's single line shrinks as a whole.
   */
  const fitSub = (b, px) => {
    const sub = b._kv.sub;
    sub.style.fontSize = `${px}px`;
    const room = sub.clientWidth - 0.5;
    if (room <= 0) return;
    const font = (size) => bodyFont(600, size);
    const text = sub.textContent;
    const words = text.split(/[ \t\n]+/).filter(Boolean);
    if (b._kv.featured || words.length < 2) {
      const w = textWidth(text, font(px));
      if (w > room) sub.style.fontSize = `${Math.max(6, (px * room) / w * 0.98).toFixed(2)}px`;
      return;
    }
    const longest = Math.max(...words.map((w) => textWidth(w, font(px))));
    if (longest > room) sub.style.fontSize = `${Math.max(6, (px * room) / longest * 0.98).toFixed(2)}px`;
  };
  const paint = () => {
    if (noteEl) noteEl.textContent = cur.date instanceof Date ? mediumDate(cur.date) : String(cur.date || '');
    for (const g of DAILY_ORDER) {
      const it = medEls[g];
      if (!it) continue;
      const done = !!cur.dailies?.[g]?.done;
      it.disc.querySelector('.kv-crown')?.remove();
      if (done) it.disc.append(h('img.kv-crown', { src: ART('crown.webp'), alt: '', width: 21, height: 21 }));
      const name = gameName(g);
      it.b.setAttribute('aria-label', done ? `${name} · ${t('dailyChallenge')} · ${t('dailyStatusCompleted')}` : `${name} · ${t('dailyChallenge')}`);
    }
  };

  let parts = null;
  const build = () => {
    const ttl = title();
    const dp = dailies();
    const kl = tile('klondike', true);
    const pair = h('div.kv-pair', {}, tile('freecell', false), tile('spider', false));
    parts = { ttl, dp, kl, pair };
    [ttl, dp, kl, pair].forEach((p, i) => { p.classList.add('kv-stagger'); p.style.setProperty('--kv-d', `${i * 70}ms`); });
    // the entrance plays once: a later re-layout (rotation, resize) must not replay it
    setTimeout(() => [ttl, dp, kl, pair].forEach((p) => p.classList.remove('kv-stagger')), 300 + 3 * 70 + 80);
    built = true;
    paint();
  };

  const layout = (mm) => {
    m = mm;
    if (!built) build();
    const { ttl, dp, kl, pair } = parts;
    const two = m.landscape && m.w >= 640 && m.w >= m.h * 1.25;
    const large = m.tablet;
    const tiny = m.h < 420;
    const short = m.short || tiny;
    const k = large ? 1.18 : (m.short || m.narrow) ? 0.86 : 1;
    // the title: 76 on a tablet, 54 on a short phone (where the eyebrow gives its line away)
    ttl._kv.word.style.fontSize = `${large ? 76 : tiny ? 46 : short ? 54 : 62}px`;
    ttl._kv.eyebrow.hidden = short && !large;
    ttl._kv.eyebrow.style.fontSize = large ? '13px' : '12px';
    const rule = ttl.querySelector('.kv-suitrule');
    rule.style.width = `${large ? 300 : 250}px`;
    el.style.setProperty('--kv-rule-gap', large ? '10px' : '4px');
    // the dailies (large on tablets)
    el.style.setProperty('--kv-m', large ? '52px' : '44px');
    el.style.setProperty('--kv-crown', large ? '24px' : '21px');
    el.style.setProperty('--kv-med-fs', large ? '14px' : '12px');
    el.style.setProperty('--kv-dp-fs', large ? '17px' : '16px');
    el.style.setProperty('--kv-dp-gap', large ? '12px' : '8px');
    el.style.setProperty('--kv-dp-pb', large ? '14px' : '10px');
    for (const c of dp.querySelectorAll('.kv-crown')) { c.width = large ? 24 : 21; c.height = large ? 24 : 21; }
    // the tiles
    for (const b of [kl, ...pair.children]) {
      const f = b._kv.featured;
      b.style.setProperty('--kv-em', `${(f ? 62 : 50) * k}px`);
      b._kv.word.style.fontSize = `${(f ? 29 : 23) * k}px`;
      b.style.setProperty('--kv-sub-fs', `${(f ? 14 : 13) * (large ? 1.1 : 1)}px`);
      b.style.minHeight = `${((f ? 64 : 70) * k) + (f ? 24 : 20)}px`;
    }
    pair.style.setProperty('--kv-pair', large ? '14px' : '12px');
    // a tile's name shrinks to its column when it would not fit (FittedBox scaleDown)
    requestAnimationFrame(() => {
      for (const b of [kl, ...pair.children]) {
        const base = (b._kv.featured ? 29 : 23) * k;
        const room = b.querySelector('.kv-tile-texts').clientWidth;
        b._kv.word.style.fontSize = `${fitSize(b._kv.word.textContent, base, room)}px`;
        fitSub(b, (b._kv.featured ? 14 : 13) * (large ? 1.1 : 1));
      }
      const word = ttl._kv.word;
      const base = parseFloat(word.style.fontSize);
      word.style.fontSize = `${fitSize(word.textContent, base, col.clientWidth / (lastTwo ? 2 : 1) - 8)}px`;
    });
    // stack or side by side
    const gapTD = large ? 24 : short ? 10 : 12;
    const gapDK = large ? 18 : short ? 10 : 14;
    const gapKP = large ? 16 : short ? 10 : 14;
    if (two !== lastTwo) arrange(two, { ttl, dp, kl, pair });
    if (!two) {
      col.style.setProperty('--kv-col', large ? '600px' : '480px');
      dp.style.marginTop = `${gapTD}px`;
      kl.style.marginTop = `${gapDK}px`;
      pair.style.marginTop = `${gapKP}px`;
    }
    // the room: the phone art on a tall stage, the tablet art on a wide one
    const dev = m.tablet || m.landscape ? 'tablet' : 'phone';
    room.style.setProperty('--kv-room-grey', `url("${ART(`room_${dev}_grey.webp`)}")`);
    room.style.setProperty('--kv-room-gold', `url("${ART(`room_${dev}_gold.webp`)}")`);
    scroll.style.setProperty('--kv-side', large ? '24px' : '16px');
  };
  let lastTwo = null;
  const arrange = (two, { ttl, dp, kl, pair }) => {
    lastTwo = two;
    if (two) {
      col.className = 'kv-home-col kv-two';
      const a = h('div', {}, ttl, dp);
      const b = h('div', {}, kl, pair);
      dp.style.marginTop = '28px';
      kl.style.marginTop = '0';
      pair.style.marginTop = '14px';
      col.replaceChildren(a, b);
    } else {
      col.className = 'kv-home-col';
      col.replaceChildren(ttl, dp, kl, pair);
    }
  };
  const stop = watchSize(parent, layout);
  // names and subtitles are measured with the web font: again once it has arrived
  document.fonts?.ready.then(() => { if (m && el.isConnected) layout(m); });

  return {
    el,
    update(d = {}) { cur = { ...cur, ...d }; paint(); },
    destroy() { stop(); stopMotes(); el.remove(); },
  };
}
