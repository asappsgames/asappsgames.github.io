/**
 * The Victory panel (board pick 6A: the app's VelvetVictoryPanel without the coin pill, the
 * XP strip and the achievement chips) and the install row below it.
 *
 * One timeline, the app's (velvet_win.dart), in ms: the panel pops in (0–340, up 18 pt from
 * 94 %), the trophy crest is stamped onto it (drops from 2.5×, lands at 190 with a squash, a
 * gold ring spreading out and ten glints, the panel jolting), the stars land one by one
 * (240 + 120·i, 420 each, −30° → 6° → 0), New Best rises (300), the stats count up
 * (300–1300), the streak pops (420), the gold action rises (420) and Home / Share (480).
 * The install row (web) rises at 600. Buttons take taps only once mostly in view. Under
 * Reduce Motion it is all simply there.
 */
import { h, icon, pressable, feedback, t, svg, EASE, clamp01, timeline, reduced, metrics, plainTitle, num, STORE } from './core.js';
import { crest, foil, goldButton, velvetButton } from './controls.js';
import { openLayer } from './layer.js';
import { fitTitle, fadeEdges } from './dialog.js';

const TOTAL = 1800;
/** fx_math.dart wob: a decaying wobble. */
const wob = (ts, f = 3, decay = 6) => (ts <= 0 ? 0 : Math.sin(Math.PI * 2 * f * ts) * Math.exp(-decay * ts));

/** A star: the gold one with its glow, or an empty well (_Star). */
function star(on, size, gradId) {
  const d = 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9-4.3-4.1 5.9-.8z';
  if (!on) {
    return svg('svg', { class: 'kv-star', viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true' },
      svg('path', { d, fill: 'color-mix(in oklab, var(--well) 70%, transparent)' }),
      svg('path', { d, fill: 'none', stroke: 'rgba(216,178,92,.45)', 'stroke-width': '1.2', 'stroke-linejoin': 'round' }));
  }
  return svg('svg', { class: 'kv-star', viewBox: '0 0 24 24', width: size, height: size, 'aria-hidden': 'true', style: 'filter: drop-shadow(0 0 4px rgba(244,224,168,.5))' },
    svg('defs', {}, svg('linearGradient', { id: gradId, x1: '0', y1: '0', x2: '0', y2: '1' },
      svg('stop', { offset: '0', 'stop-color': '#FBEBC0' }), svg('stop', { offset: '.55', 'stop-color': '#E2C06E' }), svg('stop', { offset: '1', 'stop-color': '#A87C34' }))),
    svg('path', { d, fill: `url(#${gradId})`, stroke: '#FBEBC0', 'stroke-width': '1', 'stroke-linejoin': 'round' }));
}

/** The four-point glint (_StampGlints) at (x, y), size s, turned a. */
function glintPath(x, y, s, a) {
  const pts = [[0, -s], [s * 0.2, -s * 0.2], [s, 0], [s * 0.2, s * 0.2], [0, s], [-s * 0.2, s * 0.2], [-s, 0], [-s * 0.2, -s * 0.2]];
  const c = Math.cos(a), sn = Math.sin(a);
  return `M${pts.map(([px, py]) => `${(x + px * c - py * sn).toFixed(2)} ${(y + px * sn + py * c).toFixed(2)}`).join('L')}Z`;
}

/**
 * The store badges, the QR on a desktop, and "28 more celebrations in the app".
 * @param {{qr?: boolean|'auto'}} [o]
 */
export function installRow(o = {}, cb = {}) {
  const wantQr = o.qr === true || (o.qr !== false && typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches && window.innerWidth >= 1024);
  const badges = h('div.kv-badges', {},
    h('a.kv-press', { href: STORE.appStore, target: '_blank', rel: 'noopener', 'aria-label': t('webBadgeAppStore'), onclick: () => cb.onInstall?.('appStore') },
      h('img', { src: STORE.appStoreBadge, alt: t('webBadgeAppStore'), width: 108, height: 36 })),
    h('a.kv-press', { href: STORE.googlePlay, target: '_blank', rel: 'noopener', 'aria-label': t('webBadgeGooglePlay'), onclick: () => cb.onInstall?.('googlePlay') },
      h('img', { src: STORE.googlePlayBadge, alt: t('webBadgeGooglePlay'), width: 121, height: 36 })));
  for (const a of badges.children) {
    a.addEventListener('pointerdown', () => a.classList.add('kv-down'));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) a.addEventListener(ev, () => a.classList.remove('kv-down'));
  }
  const texts = h('div.kv-install-texts', {},
    h('div.kv-install-lab', { text: t('webInstallRow') }),
    badges,
    h('div.kv-install-more', {}, icon('sparkle', { size: 15, stroke: 1.7 }), h('span', { text: t('webMoreCelebrations') })));
  const row = h(`div.kv-install${wantQr ? '.kv-qr' : ''}`, {},
    wantQr ? h('div.kv-qrbox', {}, h('img', { src: STORE.qr, alt: t('webInstallScan'), width: 96, height: 96 })) : null, texts);
  return row;
}

/**
 * Opens the Victory panel (after the celebration hands over: FX panelAt).
 * @param {HTMLElement} parent the stage
 * @param {object} data
 * @param {number} data.stars 0–3
 * @param {boolean} [data.newBestTime] [data.newBestScore]
 * @param {Array<{icon: string, value: string, label: string, count?: number}>} data.stats the three
 *   numbers, e.g. [{icon:'hand', value:'112', label:t('hudMoves')}, {icon:'timer', value:'04:36',
 *   label:t('time')}, {icon:'star', value:'1,985', count:1985, label:t('score')}]. Whole numbers
 *   count up (give `count` when `value` is formatted); others show as they are.
 * @param {number} [data.streak] the daily streak after this win (0 / absent: not a daily)
 * @param {{label: string}|null} [data.primary] the gold action ("New Game", "Today's Challenge");
 *   null: Home becomes the gold button
 * @param {boolean} [data.share=true]
 * @param {boolean} [data.install=true] the install row below the panel
 * @param {boolean|'auto'} [data.qr='auto'] the QR in the install row (auto: a desktop pointer)
 * @param {string} [data.title] default: t('victoryTitle') without its emoji
 * @param {object} cb
 * @param {() => void} [cb.onPrimary] [cb.onHome] — either closes the panel first
 * @param {(button: HTMLElement) => (Promise<string>|void)} [cb.onShare] may resolve 'copied' to
 *   show "Link copied" by the button (see shareOrCopy)
 * @param {(store: 'appStore'|'googlePlay') => void} [cb.onInstall]
 * @returns {{ el, close(): Promise, closed: Promise<'primary'|'home'|null>, seek(ms): void }}
 */
export function openVictory(parent, data, cb = {}) {
  const pr = parent.getBoundingClientRect();
  const m = metrics(pr.width, pr.height);
  const still = reduced(parent);
  const uid = Math.random().toString(36).slice(2, 8);

  // the crest, its ring and glints
  const crestEl = crest('trophy', 96);
  const ring = h('div.kv-vring');
  const glints = svg('svg', { class: 'kv-vglints', viewBox: '-100 -100 296 296', width: 296, height: 296, 'aria-hidden': 'true' },
    svg('defs', {}, svg('radialGradient', { id: `kv-g-${uid}` }, svg('stop', { offset: '0', 'stop-color': '#FFFFFF' }), svg('stop', { offset: '.3', 'stop-color': 'rgba(255,240,200,.9)' }), svg('stop', { offset: '1', 'stop-color': 'rgba(244,224,168,0)' }))));
  const glintPaths = Array.from({ length: 10 }, () => glints.appendChild(svg('path', { fill: `url(#kv-g-${uid})` })));
  const crestBox = h('div.kv-vcrest', { 'aria-hidden': 'true' }, ring, glints, crestEl);

  // web only: a short, wide stage (a phone on its side) lays the panel out in two columns,
  // the numbers beside the buttons, under a smaller crest, so the buttons stay in view
  const wide = m.landscape && m.h < 480;
  // tighter still under 300 px (568 × 320): a smaller crest, the stars, New Best and the streak
  // on one line under the title, slightly shorter buttons
  const tight = wide && m.h < 300;
  // the body: stars, New Best, the stats well, the streak
  const size = tight ? 26 : wide ? 30 : m.tablet ? 38 : 34;
  const stars = Array.from({ length: 3 }, (_, i) => star(i < data.stars, size, `kv-s-${uid}-${i}`));
  const starsRow = h('div.kv-stars', { role: 'img', 'aria-label': t('winStarsLabel', { stars: data.stars }) }, stars);
  starsRow.style.setProperty('--kv-star', `${size}px`);
  const bestWords = [data.newBestTime ? t('newBestTimeBadge') : null, data.newBestScore ? t('newBestScoreBadge') : null].filter(Boolean);
  const best = bestWords.length ? h('div.kv-nbest', {}, icon('bolt', { size: 15, stroke: 2 }), h('span', { text: bestWords.join('  ·  ') })) : null;
  const cells = (data.stats || []).map((s) => {
    const n = s.count ?? (/^-?\d+$/.test(String(s.value)) ? Number(s.value) : null);
    const b = h('b', { text: s.value });
    const cell = h('div.kv-wcell', { role: 'group', 'aria-label': `${s.label}: ${s.value}` }, icon(s.icon, { size: 17, stroke: 1.8 }), b, h('small', { text: s.label, 'aria-hidden': 'true' }));
    b.setAttribute('aria-hidden', 'true');
    return { b, n, value: s.value };
  });
  const well = h('div.kv-well2', {}, cells.map((c) => c.b.parentElement));
  well.style.setProperty('--kv-wnum', m.tablet ? '24px' : '22px');
  const streak = data.streak > 0 ? h('div.kv-streak', {}, icon('flame', { size: 20, stroke: 1.9 }), h('span', { text: t('dayStreakFormat', { count: data.streak }) })) : null;
  const body = h('div.kv-vbody', {}, starsRow, best, well, streak);

  // the actions: one per panel (a second tap must not start two games); Share may repeat
  let acted = false;
  let layer;
  const act = (kind) => {
    if (acted) return;
    acted = true;
    feedback(cb);
    layer.close(kind);
  };
  const primary = data.primary ? goldButton({ label: data.primary.label, icon: 'play', onTap: () => act('primary') }) : null;
  const home = data.primary ? velvetButton({ label: t('home'), icon: 'home', onTap: () => act('home') }) : goldButton({ label: t('home'), icon: 'home', onTap: () => act('home') });
  let shareCell = null;
  if (data.share !== false) {
    const shareBtn = velvetButton({ ariaLabel: t('share'), icon: 'share', onTap: async () => {
      feedback(cb);
      const r = await cb.onShare?.(shareBtn);
      if (r === 'copied') {
        shareCell.querySelector('.kv-copied')?.remove();
        const tip = h('span.kv-copied', { role: 'status', text: t('webLinkCopied') });
        shareCell.append(tip);
        setTimeout(() => tip.remove(), 2200);
      }
    } });
    shareCell = h('div.kv-sharecell', {}, shareBtn);
  }
  const rowB = h(`div.kv-vrow${shareCell ? '' : '.kv-noshare'}`, {}, home, shareCell);
  const actions = h('div.kv-vacts', {}, primary, rowB);

  const title = plainTitle(data.title ?? t('victoryTitle'));
  const titleId = `kv-vt-${uid}`;
  const titleEl = foil(title, { size: 36, tag: 'h2', id: titleId, cls: 'kv-card-title' });
  titleEl.style.margin = '0';
  // two columns (wide): the stars and New Best go under the title across the whole card, the
  // numbers and the streak sit beside the buttons
  const head = h('div.kv-card-head', {}, titleEl);
  if (tight) head.append(h('div.kv-vline', {}, starsRow, best, streak));
  else if (wide) head.append(starsRow, ...(best ? [best] : []));
  const card = h('div.kv-card', {}, head, body, actions);
  const panel = h(`div.kv-vpanel${wide ? '.kv-vwide' : ''}${tight ? '.kv-tight' : ''}`, {}, crestBox, card);
  const install = data.install === false ? null : installRow({ qr: data.qr ?? 'auto' }, cb);
  const group = h('div.kv-vgroup', {}, panel, install);
  group.style.setProperty('--kv-vmax', wide ? '640px' : m.tablet ? '440px' : '400px');
  const wrap = h('div.kv-vwrap', {}, group);
  wrap.style.setProperty('--kv-vside', m.tablet ? '40px' : m.w < 380 ? '16px' : '24px');
  if (wide) wrap.style.paddingBlock = '6px';

  layer = openLayer(parent, { kind: 'victory', focusEl: card, labelledby: titleId, dismissible: false, outMs: 200 });
  layer.el.append(h('div.kv-vglow'), wrap);

  // on a short stage the middle scrolls; the title and the buttons stay in view
  let userScrolled = false;
  body.addEventListener('wheel', () => { userScrolled = true; }, { passive: true });
  body.addEventListener('touchmove', () => { userScrolled = true; }, { passive: true });
  let fader = null;
  const fit = () => {
    fitTitle(titleEl, title, 36);
    body.classList.remove('kv-scroll');
    body.style.maxHeight = '';
    const room = wrap.clientHeight - (wide ? 12 : 20);
    // layout sizes (offsetHeight): the panel is still scaled while it pops in
    const over = panel.offsetHeight - room;
    if (over > 0) {
      const bh = body.offsetHeight;
      body.classList.add('kv-scroll');
      body.style.maxHeight = `${Math.max(72, bh - over)}px`;
      fader ||= fadeEdges(body);
      fader();
    }
  };
  requestAnimationFrame(fit);
  document.fonts?.ready.then(() => layer.el.isConnected && fit());
  const ro = new ResizeObserver(fit);
  ro.observe(wrap);

  // the timeline
  let revealed = false;
  const at = (from, dur, ease = EASE.linear, ms) => ease(clamp01((ms - from) / dur));
  const rise = (el, from, ms, button) => {
    if (!el) return;
    const x = at(from, 300, EASE.outCubic, ms);
    el.style.opacity = String(x);
    el.style.transform = `translateY(${10 * (1 - x)}px)`;
    if (button) el.style.pointerEvents = x < 0.7 ? 'none' : '';
  };
  const frame = (ms) => {
    const pop = at(0, 340, EASE.emphDecel, ms);
    const shake = ms >= 180 && ms < 520 ? 2.6 * wob((ms - 190) / 1000, 11, 16) : 0;
    panel.style.opacity = String(pop);
    panel.style.transform = `translateY(${18 * (1 - pop) + shake}px) scale(${0.94 + 0.06 * pop})`;
    panel.style.pointerEvents = ms < 300 ? 'none' : '';
    // the crest stamp
    let scale, op = 1;
    if (ms < 190) {
      const u = clamp01((ms - 60) / 130);
      scale = 2.5 - 1.5 * u * u;
      op = clamp01((ms - 60) / 50);
    } else {
      const ts = (ms - 190) / 1000;
      scale = 1 - 0.13 * Math.exp(-9 * ts) * Math.cos(2 * Math.PI * 4 * ts);
    }
    crestEl.style.opacity = String(op);
    crestEl.style.transform = `scale(${scale})`;
    const r = clamp01((ms - 190) / 460);
    ring.style.opacity = ms >= 190 && r < 1 ? String(1 - r) : '0';
    ring.style.transform = `scale(${0.9 + 1.7 * EASE.outCubic(r)})`;
    const u = clamp01((ms - 190) / 420);
    const showG = ms >= 190 && u < 1;
    glints.style.opacity = showG ? String(1 - u) : '0';
    if (showG) {
      const rad = 44 + 74 * EASE.outCubic(u), s = (1 - u) * 1.3 * 9;
      glintPaths.forEach((p, j) => {
        const a = (j / 10) * Math.PI * 2 + 0.3;
        p.setAttribute('d', glintPath(48 + Math.cos(a) * rad, 48 + Math.sin(a) * rad, s, a));
      });
    }
    // the stars
    stars.forEach((st, i) => {
      const x = at(240 + i * 120, 420, EASE.linear, ms);
      if (x <= 0) { st.style.opacity = '0'; return; }
      let sc, turn;
      if (x < 0.65) { const y = EASE.out(x / 0.65); sc = 1.3 * y; turn = -30 + 36 * y; } else { const y = EASE.inOut((x - 0.65) / 0.35); sc = 1.3 - 0.3 * y; turn = 6 - 6 * y; }
      st.style.opacity = String(Math.min(1, x * 3));
      st.style.transform = `rotate(${turn}deg) scale(${sc})`;
    });
    rise(best, 300, ms);
    // the count-up
    const c = at(300, 1000, EASE.outCubic, ms);
    for (const cell of cells) cell.b.textContent = cell.n == null || c >= 1 ? cell.value : num(Math.round(cell.n * c));
    // the streak pops (from 60 %, a little past full size, then settles)
    if (streak) {
      const x = at(420, 420, EASE.linear, ms);
      const sc = x < 0.7 ? 0.6 + 0.48 * EASE.out(x / 0.7) : 1.08 - 0.08 * EASE.inOut((x - 0.7) / 0.3);
      streak.style.opacity = String(clamp01(x * 2));
      streak.style.transform = `scale(${sc})`;
    }
    if (primary) rise(primary, 420, ms, true);
    rise(rowB, primary ? 480 : 420, ms, true);
    rise(install, 600, ms, true);
    // the middle glides up once the numbers have counted, to show what is below
    if (!revealed && ms >= 1000) {
      revealed = true;
      if (!userScrolled && body.classList.contains('kv-scroll') && body.scrollHeight > body.clientHeight + 1) body.scrollTo({ top: body.scrollHeight, behavior: 'smooth' });
    }
  };
  const tl = timeline(TOTAL, frame);
  if (still) tl.seek(TOTAL);

  const ctrl = {
    el: layer.el,
    closed: layer.closed.then((v) => {
      ro.disconnect();
      tl.stop();
      if (v === 'primary') cb.onPrimary?.();
      else if (v === 'home') cb.onHome?.();
      return v;
    }),
    close: () => layer.close(null),
    /** Freezes the timeline at `ms` (playground screenshots). */
    seek: (ms) => tl.seek(ms),
  };
  return ctrl;
}
