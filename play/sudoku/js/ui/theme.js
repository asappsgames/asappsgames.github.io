/**
 * The three free themes in the app's Platinum Glass look (White = Light,
 * Black = Dark, Pink = Soft), as CSS custom properties.
 *
 * Tokens come from the app's PlatinumPalette / BoardPalette
 * (lib/widgets/platinum, lib/widgets/game/board_widget.dart): the
 * "stronger glass" washes per theme, the standard BoardLook line inks
 * (thin 0.09 × 1.6, thick 0.42 × 1.2 on light; 0.10 / 0.46 on dark), and
 * the Smart Hint washes solved the app's way — each starts strong and
 * steps back only as far as every digit (3:1) and note (4.5:1) on it needs.
 */

export const THEMES = {
  light: {
    key: 'White', dark: false, top: '#F1F3F7', bot: '#EBEEF4', ink: '#0B1220', user: '#005B96', danger: '#D93A3F',
    dangerInk: '#AB2E32', muted: '#575D68', noteHi: '#145EA7', status: '#434955', soft: '#333A46', deep: '#1873CC',
    pbot: '#1565B4', accInk: '#145EA7', acc: '#1E90FF', sel: '#BADBED', tint: '#1C3664', cellBg: '#F9F9F9',
    thinA: 0.144, thickA: 0.504, relA: 0.224, sameA: 0.325, lensA: 0.251, rim: 'rgba(24,115,204,.9)', glowA: 0.38,
    dlg: 'rgba(255,255,255,.97)', meta: '#EEF1F6',
  },
  dark: {
    key: 'Black', dark: true, top: '#313D45', bot: '#2B373F', ink: '#F9F9F9', user: '#B2E6D4', danger: '#FFA0A0',
    dangerInk: '#FFD9D9', muted: '#E0E2E3', noteHi: '#B7DEFF', status: '#C5C9CB', soft: '#E0E2E3', deep: '#447399',
    pbot: '#3C6587', accInk: '#B7DEFF', acc: '#72BFFF', sel: '#2986CC', tint: '#000000', cellBg: '#20292F',
    thinA: 0.16, thickA: 0.552, relA: 0.18, sameA: 0.318, lensA: 0.18, rim: '#A3D5FF', glowA: 0.55,
    dlg: 'rgba(71,86,96,.96)', meta: '#2E3A42',
  },
  soft: {
    key: 'Pink', dark: false, top: '#FFE0E6', bot: '#FFD3DB', ink: '#2A1016', user: '#005B96', danger: '#CC373B',
    dangerInk: '#9E2A2E', muted: '#6A4A51', noteHi: '#923157', status: '#5F4147', soft: '#503339', deep: '#C04173',
    pbot: '#A93965', accInk: '#923157', acc: '#C04173', sel: '#BADBED', tint: '#3A1F27', cellBg: '#FFCCD9',
    thinA: 0.144, thickA: 0.504, relA: 0.18, sameA: 0.286, lensA: 0.188, rim: 'rgba(192,65,115,.9)', glowA: 0.38,
    dlg: 'rgba(255,255,255,.97)', meta: '#FFDAE1',
  },
};

// ─── colour maths ───────────────────────────────────────────────────

/** '#RRGGBB' → [r, g, b] 0–255. */
export const hexRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export const rgba = (h, a) => {
  const [r, g, b] = hexRgb(h);
  return `rgba(${r},${g},${b},${+a.toFixed(3)})`;
};
/** Straight-alpha blend of fg (rgb + alpha) over an opaque bg (rgb). */
const over = (fg, a, bg) => fg.map((c, i) => c * a + bg[i] * (1 - a));
const mix = (a, b, t) => a.map((c, i) => c + (b[i] - c) * t);
const lum = (rgb) => {
  const ch = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
};
/** WCAG contrast ratio of two opaque colours. */
export const contrast = (a, b) => {
  const la = lum(a);
  const lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
};

const WHITE = [255, 255, 255];
const HINT_BLUE_LIGHT = '#2F7BEA';
const HINT_BLUE_DARK = '#5AA9FF';
const HINT_GREEN = '#34C759';
const HINT_ORANGE_LIGHT = '#FF9500';
const HINT_ORANGE_DARK = '#FFB340';

/** The colour tool's nine keys (CellColours.keys) and wash alpha. */
export const CELL_COLOURS = ['#FF9500', '#007AFF', '#FF3B30', '#32ADE6', '#AF52DE', '#34C759', '#FF2D55', '#FFCC00', '#8E8E93'];
const COLOUR_WASH = 0.85;
const NEAR_BLACK = '#1C1C1E';

/** The grounds the board sheet can sit on (both page ends and both light pools). */
function sheetGrounds(t) {
  const top = hexRgb(t.top);
  const bot = hexRgb(t.bot);
  const sheet = (page) => (t.dark ? mix(hexRgb(t.cellBg), WHITE, 0.03) : over(WHITE, 0.9, page));
  return [
    sheet(top),
    sheet(bot),
    sheet(over(hexRgb(t.acc), t.dark ? 0.14 : 0.15, top)),
    sheet(over(hexRgb(t.sel), t.dark ? 0.16 : 0.38, bot)),
  ];
}

function solveWash(t, baseHex, want, floor) {
  const sheets = sheetGrounds(t);
  const ink = hexRgb(t.ink);
  const muted = hexRgb(t.muted);
  const inks = [
    [mix(ink, muted, 0.5), 4.5],
    [muted, 4.5],
    [ink, 3],
    [hexRgb(t.user), 3],
    [hexRgb(t.danger), 3],
  ];
  const base = hexRgb(baseHex);
  const ok = (a) => sheets.every((s) => inks.every(([c, need]) => contrast(c, over(base, a, s)) >= need));
  let a = want;
  while (a > floor && !ok(a)) a -= 0.01;
  return rgba(baseHex, a < floor ? floor : a);
}

const colourFill = (t, colour) => over(hexRgb(CELL_COLOURS[colour - 1]), COLOUR_WASH, sheetGrounds(t)[0]);
const toRgb = (c) => (Array.isArray(c) ? c : hexRgb(c));
const hexOf = (rgb) => `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;

/** Ink for text on a coloured cell: the ink when it keeps `need`, else near-black or white (CellColourInks.inkOn). */
export function inkOnColour(t, colour, ink, need) {
  const fill = colourFill(t, colour);
  if (contrast(toRgb(ink), fill) >= need) return Array.isArray(ink) ? hexOf(ink) : ink;
  return contrast(hexRgb(NEAR_BLACK), fill) >= contrast(WHITE, fill) ? NEAR_BLACK : '#FFFFFF';
}

/** A wrong digit stays red on a coloured cell; when red falls under 3:1 it gets an outline (CellColourInks.wrongOutline). */
export function wrongOutline(t, colour) {
  const fill = colourFill(t, colour);
  if (contrast(hexRgb(t.danger), fill) >= 3) return null;
  return contrast(hexRgb(NEAR_BLACK), fill) >= contrast(WHITE, fill) ? NEAR_BLACK : '#FFFFFF';
}

/** The theme's note ink (half-way between ink and muted, as the app's BoardPalette.note). */
export const noteInk = (t) => mix(hexRgb(t.ink), hexRgb(t.muted), 0.5);

/** Moves a text colour toward the ink (white on dark) until it reaches `need` on `ground` (hint_sheet.dart). */
function liftTo(colorHex, groundRgb, need, towardRgb) {
  let c = hexRgb(colorHex);
  for (let k = 0; k < 20 && contrast(c, groundRgb) < need; k++) c = mix(c, towardRgb, 0.08);
  return hexOf(c);
}

/** The CSS custom properties of a theme. */
export function themeVars(name) {
  const t = THEMES[name] || THEMES.light;
  const d = t.dark;
  const ink = hexRgb(t.ink);
  const note = mix(ink, hexRgb(t.muted), 0.5);
  const v = {
    '--top': t.top,
    '--bot': t.bot,
    '--ink': t.ink,
    '--user': t.user,
    '--danger': t.danger,
    '--danger-ink': t.dangerInk,
    '--muted': t.muted,
    '--note': `rgb(${note.map(Math.round).join(',')})`,
    '--note-hi': t.noteHi,
    '--status': t.status,
    '--soft': t.soft,
    '--deep': t.deep,
    '--pbot': t.pbot,
    '--acc-ink': t.accInk,
    '--acc': t.acc,
    '--dlg': t.dlg,
    '--glass': d ? 'rgba(255,255,255,.13)' : 'rgba(255,255,255,.5)',
    '--rimc': d ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.9)',
    '--well': d ? 'rgba(255,255,255,.07)' : rgba(t.ink, 0.045),
    '--well2': d ? 'rgba(255,255,255,.12)' : rgba(t.ink, 0.08),
    '--sh': d ? 'rgba(0,0,0,.35)' : rgba(t.tint, 0.14),
    '--glow': d ? rgba(t.deep, 0.6) : rgba(t.acc, 0.5),
    '--quiet': d ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.9)',
    '--sheet': d ? `rgb(${mix(hexRgb(t.cellBg), WHITE, 0.03).map(Math.round).join(',')})` : 'rgba(255,255,255,.9)',
    '--sheet-rim': `rgba(255,255,255,${d ? 0.08 : 0.95})`,
    '--sheet-near': d ? 'rgba(0,0,0,.3)' : rgba(t.tint, 0.06),
    '--sheet-far': d ? 'rgba(0,0,0,.7)' : rgba(t.tint, 0.3),
    '--thin': rgba(t.ink, t.thinA),
    '--thick': rgba(t.ink, t.thickA),
    '--rel': rgba(t.acc, t.relA),
    '--same': rgba(t.acc, t.sameA),
    '--lens': rgba(t.acc, t.lensA),
    '--lens-rim': t.rim,
    '--lens-glow': rgba(t.acc, t.glowA),
    '--lens-sheen': d ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.4)',
    '--lens-note': d ? '#FFFFFF' : t.ink,
    '--hint-cause': d ? solveWash(t, HINT_BLUE_DARK, 0.54, 0.42) : solveWash(t, HINT_BLUE_LIGHT, 0.4, 0.26),
    '--hint-target': d ? solveWash(t, HINT_GREEN, 0.54, 0.42) : solveWash(t, HINT_GREEN, 0.44, 0.3),
    '--hint-target-ring': rgba(HINT_GREEN, 0.9),
    '--hint-affected': d ? solveWash(t, HINT_ORANGE_DARK, 0.52, 0.4) : solveWash(t, HINT_ORANGE_LIGHT, 0.42, 0.28),
    '--hint-outline': d ? rgba(HINT_BLUE_DARK, 0.95) : rgba(HINT_BLUE_LIGHT, 0.9),
    '--hint-strike': d ? '#FFB067' : '#B8520E',
    '--mark': d ? '#9AC9FF' : '#1F63C8',
    // Digits inside the selection lens: 30 % toward the ink (45 % toward white on dark), as the app does.
    '--user-lens': hexOf(d ? mix(hexRgb(t.user), WHITE, 0.45) : mix(hexRgb(t.user), ink, 0.3)),
    '--danger-lens': hexOf(d ? mix(hexRgb(t.danger), WHITE, 0.45) : mix(hexRgb(t.danger), ink, 0.3)),
    // Hint-sheet words: the app's hues, lifted to 4.5:1 on the sheet.
    '--hint-cause-ink': liftTo(d ? '#8CC2FF' : '#1F63C8', d ? [71, 86, 96] : WHITE, 4.5, d ? WHITE : [0, 0, 0]),
    '--hint-target-ink': liftTo(d ? '#5EDB82' : '#197A36', d ? [71, 86, 96] : WHITE, 4.5, d ? WHITE : [0, 0, 0]),
    '--hint-affected-ink': liftTo(d ? '#FFB067' : '#B8520E', d ? [71, 86, 96] : WHITE, 4.5, d ? WHITE : [0, 0, 0]),
    '--dlg-solid': d ? 'rgb(71,86,96)' : '#FFFFFF',
    '--seg-on': d ? 'rgba(255,255,255,.16)' : '#FFFFFF',
    '--chip-ink': d ? t.soft : t.status,
    '--focus': d ? '#B7DEFF' : t.accInk,
    '--track-off': d ? 'rgba(255,255,255,.18)' : rgba(t.ink, 0.16),
    '--mark-ink': d ? '#10202E' : '#FFFFFF',
    '--page-bg': `radial-gradient(120% 60% at 20% 0%,${rgba(t.acc, d ? 0.14 : 0.15)},transparent 70%),radial-gradient(120% 70% at 100% 100%,${rgba(t.sel, d ? 0.16 : 0.38)},transparent 70%),linear-gradient(${t.top},${t.bot})`,
    '--meta': t.meta,
  };
  for (let c = 1; c <= 9; c++) v[`--cc${c}`] = rgba(CELL_COLOURS[c - 1], COLOUR_WASH);
  return v;
}

/** Applies a theme to an element (the page root). */
export function applyTheme(el, name) {
  const vars = themeVars(name);
  for (const [k, val] of Object.entries(vars)) el.style.setProperty(k, val);
  el.dataset.theme = name;
  el.style.colorScheme = THEMES[name]?.dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEMES[name]?.meta || '#EEF1F6');
}

/** The theme to show: the saved choice, else the device's light/dark. */
export function resolveTheme(saved) {
  if (saved && THEMES[saved]) return saved;
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
