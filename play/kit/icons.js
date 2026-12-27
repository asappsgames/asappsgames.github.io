// One icon style for all three games.
const I = (d, w = 2) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ic = {
  back: I('<path d="M15 5l-7 7 7 7"/>', 2.4), next: I('<path d="M9 5l7 7-7 7"/>', 2.4), pause: I('<path d="M9 6v12M15 6v12"/>', 2.8), undo: I('<path d="M9 7L4.5 11.5 9 16"/><path d="M5 11.5h9a5 5 0 0 1 0 10h-2"/>'),
  share: I('<path d="M12 14.5V4.500M8.200 8L12 4.200 15.800 8"/><path d="M6.500 11.500H5.500v8h13v-8h-1"/>'),
  eye: I('<path d="M3 12s3.500-6 9-6 9 6 9 6-3.500 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.600"/>'),
  camera: I('<path d="M4 8.500h3.500L9 6h6l1.500 2.500H20v10H4z"/><circle cx="12" cy="13" r="3.400"/>'), close: I('<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>', 2.6),
  cal: I('<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10.2h16M8.500 3v4.200M15.500 3v4.200"/>'),
  medal: I('<circle cx="12" cy="14.500" r="5.500"/><path d="M9 9.500L6.500 3.500M15 9.500l2.500-6M10.500 14.500l1.200 1.300 2.100-2.500"/>'),
  gear: I('<path d="M5 8h9M18 8h1M5 16h1M10 16h9"/><circle cx="16" cy="8" r="2.2"/><circle cx="8" cy="16" r="2.2"/>'),
  sound: I('<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path class="on" d="M15.5 9.5a3.6 3.6 0 0 1 0 5M18 7a7 7 0 0 1 0 10"/><path class="off" d="M16 9.5l5 5M21 9.5l-5 5"/>'), again: I('<path d="M4.5 12a7.5 7.5 0 1 0 2.6-5.7"/><path d="M4 4v4.5h4.5"/>'),
  moon: I('<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>'), list: I('<path d="M5 7h.01M5 12h.01M5 17h.01M9.5 7H19M9.5 12H19M9.5 17H19"/>', 2.4), hint: I('<path d="M9.5 18h5M10.5 21h3"/><path d="M8.6 15a6 6 0 1 1 6.8 0c-.5.4-.9 1-.9 1.6h-5c0-.6-.4-1.2-.9-1.6z"/>'),
  music: I('<path d="M9 17.5V6l10-2v11.5"/><circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/><path class="off" d="M4 4l16 16"/>'), lock: I('<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>'),
};
