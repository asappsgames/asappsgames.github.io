// Every place and every mission of the game: its module and its files. Add yours here and in levels.js; nothing else needs to know about it.
// A module and its files are fetched when the place or the mission is played, not before. Files: [name inside assets/, size in KB for the loading bar].
// What a module gets: the files by their name without folder and ending (assets/gorge/rock.bin -> rock), .bin opened by loadPack(), .pic.bin (large grey pictures) as { tex: [textures], free() } (yours: call free() when they are drawn into your own).

/** make: name of the function in the module: make(core, metals, { ...files, gear, mirror }, G) -> the place, see canyon.js and NOTES.md */
export const PLACE = {
  canyon: { module: () => import('./canyon.js'), make: 'createCanyon', files: [['canyon.bin', 514], ['clouds.pic.bin', 113], ['viaduct.bin', 109]] },
  gorge: { module: () => import('./gorge.js'), make: 'createGorge', files: [['gorge/land.bin', 494], ['gorge/ice.bin', 355], ['gorge/eye.bin', 149], ['gorge/huts.bin', 17]] },
  fjord: { module: () => import('./fjord.js'), make: 'createFjord', files: [['fjord/fjord.bin', 338], ['fjord/shore.bin', 25], ['fjord/ceiling.pic.bin', 182]] },
  ravine: { module: () => import('./ravine.js'), make: 'createRavine', files: [['ravine/land.bin', 461], ['ravine/plants.bin', 159], ['ravine/hill.bin', 271], ['clouds.pic.bin', 113]] },
  chasm: { module: () => import('./chasm.js'), make: 'createChasm', files: [] },
  needles: { module: () => import('./needles.js'), make: 'createNeedles', files: [['needles/land.bin', 535], ['needles/sea.pic.bin', 226], ['needles/props.bin', 5], ['needles/village.bin', 17]] },
  valley: { module: () => import('./valley.js'), make: 'createDrowned', files: [['valley/land.bin', 437], ['valley/dam.bin', 155], ['valley/village.bin', 271], ['fjord/shore.bin', 25], ['clouds.pic.bin', 113]] },
  city: { module: () => import('./city.js'), make: 'createCity', files: [["city/props.bin",51]] },
};

/** make(G, { ...files of the mission, ...files of the place }) -> the mission, see mission-train.js and NOTES.md */
export const MISSION = {
  c1: { module: () => import('./mission-train.js'), make: 'createTrain', files: [['train.bin', 142], ['wreck.bin', 74]] },
  c2: { module: () => import('./mission-barge.js'), make: 'createBarge', files: [['train.bin', 142], ['wreck.bin', 74], ['barge.bin', 161], ['fall.bin', 38]] },
  c3: { module: () => import('./mission-pass.js'), make: 'createPass', files: [['gorge/walker.bin', 80], ['gorge/stone.bin', 34], ['gorge/slide.bin', 45]] },
  c4: { module: () => import('./mission-eye.js'), make: 'createEye', files: [['gorge/split.bin', 39]] },
  // today's bullet, in the place of the day (daily.js). files may also be a function of the level
  daily: { module: () => import('./mission-daily.js'), make: 'createDaily', files: (L) => [['daily.bin', 55], ...(L.plan?.kind === 'drone' ? [['train.bin', 142]] : [])] },
  c5: { module: () => import('./mission-mines.js'), make: 'createMines', files: [['fjord/ships.bin', 191]] },
  c6: { module: () => import('./mission-walker.js'), make: 'createWalker', files: [['fjord/walker.bin', 408], ['fjord/crag.bin', 160]] },
  c7: { module: () => import('./mission-digger.js'), make: 'createDigger', files: [['ravine/digger.bin', 90]] },
  c8: { module: () => import('./mission-nest.js'), make: 'createNest', files: [['ravine/digger.bin', 90], ['ravine/nest.bin', 105]] },
  // the long watch (watch.js, one file for each place)
  w1: { module: () => import('./watch-gorge.js'), make: 'createWatchGorge', files: [['gorge/walker.bin', 80], ['gorge/stone.bin', 34], ['watch/watch.bin', 76]] },
  w2: { module: () => import('./watch-fjord.js'), make: 'createWatchFjord', files: [['fjord/ships.bin', 191], ['watch/watch.bin', 76]] },
  w3: { module: () => import('./watch-ravine.js'), make: 'createWatchRavine', files: [['ravine/nest.bin', 105], ['watch/watch.bin', 76]] },
  w4: { module: () => import('./watch-city.js'), make: 'createWatchCity', files: [['city/king.bin', 59], ['watch/watch.bin', 76], ['watch/city.bin', 113]] },
  c9: { module: () => import('./mission-ships.js'), make: 'createShips', files: [['chasm/ships.bin', 166]] },
  c10: { module: () => import('./mission-hole.js'), make: 'createHole', files: [['chasm/tower.bin', 127]] },
  // the range (levels.js, RANGE): two short trials in every place. No files: their things are turned in code (range-toys.js)
  t01: { module: () => import('./range-canyon.js'), make: 'createT01', files: [] },
  t02: { module: () => import('./range-canyon.js'), make: 'createT02', files: [] },
  t03: { module: () => import('./range-gorge.js'), make: 'createT03', files: [] },
  t04: { module: () => import('./range-gorge.js'), make: 'createT04', files: [] },
  t05: { module: () => import('./range-fjord.js'), make: 'createT05', files: [] },
  t06: { module: () => import('./range-fjord.js'), make: 'createT06', files: [] },
  t07: { module: () => import('./range-ravine.js'), make: 'createT07', files: [] },
  t08: { module: () => import('./range-ravine.js'), make: 'createT08', files: [] },
  t09: { module: () => import('./range-chasm.js'), make: 'createT09', files: [] },
  t10: { module: () => import('./range-chasm.js'), make: 'createT10', files: [] },
  t11: { module: () => import('./range-needles.js'), make: 'createT11', files: [] },
  t12: { module: () => import('./range-needles.js'), make: 'createT12', files: [] },
  t13: { module: () => import('./range-city.js'), make: 'createT13', files: [] },
  t14: { module: () => import('./range-city.js'), make: 'createT14', files: [] },
  t15: { module: () => import('./range-valley.js'), make: 'createT15', files: [] },
  t16: { module: () => import('./range-valley.js'), make: 'createT16', files: [] },
  c11: { module: () => import('./mission-cables.js'), make: 'createCables', files: [['needles/cars.bin', 143]] },
  c12: { module: () => import('./mission-crown.js'), make: 'createCrown', files: [['needles/crown.bin', 186]] },
  c15: { module: () => import('./mission-dam.js'), make: 'createDam', files: [['valley/machines.bin', 74]] },
  c16: { module: () => import('./mission-kraken.js'), make: 'createKrakenMission', files: [['valley/kraken.bin', 49]] },
  c13: { module: () => import('./mission-clock.js'), make: 'createClock', files: [["city/clock.bin",132]] },
  c14: { module: () => import('./mission-trams.js'), make: 'createTrams', files: [["city/king.bin",59]] },
};
