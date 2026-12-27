// What the garage offers. Plain data for the menus, no three.js; how each part looks stands in looks.js under the same id.
// not: cars it does not fit; the garage leaves it out there, and the game draws nothing.
// The first of every list is free. color: the dot on the button. need: suns to earn first. They change the picture, never the driving.
export const PARTS = {
  paint: [
    { id: 'own' }, { id: 'coral', color: '#ff6a5a', need: { suns: 1 } }, { id: 'ink', color: '#1a2350', need: { suns: 6 } }, { id: 'lagoon', color: '#1f93b8', need: { suns: 11 } }, { id: 'mint', color: '#9fe8c4', need: { suns: 17 } },
    { id: 'ash', color: '#8d939c', need: { suns: 24 } }, { id: 'pearl', color: '#f1e7dc', need: { suns: 31 } }, { id: 'gold', color: '#e8b13a', need: { suns: 43 } }, { id: 'plum', color: '#7a1f5e', need: { suns: 59 } },
  ],
  wheels: [{ id: 'own' }, { id: 'classic', need: { suns: 3 } }, { id: 'star', need: { suns: 13 } }, { id: 'mesh', need: { suns: 23 } }, { id: 'disc', need: { suns: 37 } }, { id: 'turbine', need: { suns: 92 } }],
  flame: [{ id: 'blue', color: '#4aa8ff' }, { id: 'rose', color: '#ff5aa8', need: { suns: 7 } }, { id: 'violet', color: '#9a6bff', need: { suns: 18 } }, { id: 'green', color: '#4affa0', need: { suns: 34 } }, { id: 'white', color: '#eaf6ff', need: { suns: 56 } }],
  glow: [{ id: 'none' }, { id: 'magenta', color: '#ff4aa8', need: { suns: 9 } }, { id: 'cyan', color: '#35e0ff', need: { suns: 19 } }, { id: 'amber', color: '#ffb13b', need: { suns: 29 } }, { id: 'lime', color: '#7dff5a', need: { suns: 47 } }, { id: 'violet', color: '#8a5bff', need: { suns: 77 } }],
  livery: [{ id: 'none' }, { id: 'twin', need: { suns: 5 }, not: ['lampion'] }, { id: 'arrow', need: { suns: 14 }, not: ['moss', 'lampion'] }, { id: 'checker', need: { suns: 25 }, not: ['lampion'] }, { id: 'number', need: { suns: 35 }, not: ['duchess', 'lampion', 'clover'] }, { id: 'stars', need: { suns: 49 }, not: ['lampion'] }, { id: 'waves', need: { suns: 65 }, not: ['moss', 'lampion'] }, { id: 'flames', need: { suns: 88 }, not: ['lampion'] }],
  roof: [{ id: 'none' }, { id: 'flag', need: { suns: 8 } }, { id: 'pinwheel', need: { suns: 28 } }, { id: 'box', need: { suns: 42 }, not: ['duchess', 'brick', 'hauler', 'zephyr', 'kettle', 'fathom', 'lampion', 'koi', 'scarab', 'saucer', 'clover', 'booster'] }, { id: 'lamps', need: { suns: 51 }, not: ['duchess', 'moss', 'otter', 'hauler', 'zephyr', 'kettle', 'fathom', 'lampion', 'koi', 'saucer', 'clover', 'booster'] }, { id: 'surf', need: { suns: 69 }, not: ['duchess', 'moss', 'brick', 'otter', 'hauler', 'zephyr', 'kettle', 'fathom', 'lampion', 'koi', 'scarab', 'saucer', 'clover', 'booster'] }],
  plate: [{ id: 'moon' }, { id: 'star', need: { suns: 2 } }, { id: 'wave', need: { suns: 12 } }, { id: 'fish', need: { suns: 22 } }, { id: 'leaf', need: { suns: 40 } }, { id: 'peak', need: { suns: 80 } }],
};
