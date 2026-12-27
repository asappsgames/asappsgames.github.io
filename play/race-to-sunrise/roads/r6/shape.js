// r6, Fire mountain: the plain numbers of the road (shape, speed, danger). No pictures in here.
// Away from the mountain along a river of lava, in one long bend back towards it, through its bombs, up its foot, through a tube into the crater,
// over the bridge of cooling lava, behind the falling curtain, down into the first light, and round to face the mountain again.
export const AT = {
  field: 120, turned: 820, bombs: 960, bends: 1660, tunnel: 2290, crater: 2690, bridge: 2730, bridgeEnd: 3180, curtain: 3240, curtainEnd: 3560, rim: 3640, down: 3700, colours: 4300, turn: 4540, turnEnd: 5120, finish: 5820,
};
export const CUT = { from: 1838, to: 2060, side: -1, gap: 1.0, width: 7.4, open: 56, bonus: 0.80 };

export const shape = {
  y0: 9, from: -420, to: 8800, start: 38, finish: AT.finish, loop: { at: 7740, length: 168 },
  bends: [[120, 640, -1 / 300], [720, 900, -1 / 420], [1010, 1190, 1 / 700], [1300, 1480, -1 / 700], [1680, 1800, 1 / 150], [1850, 2090, -1 / 140], [2130, 2250, 1 / 150], [2330, 2620, 1 / 900], [3230, 3560, 1 / 230], [3700, 3960, 1 / 600], [4040, 4320, -1 / 560], [4540, 5120, -1 / 215]],
  grades: [[-420, 0.30], [-406, 0.30], [-404, 0], [560, 0], [640, 0.010], [900, 0.010], [980, 0.004], [1640, 0.004], [1720, 0.074], [2240, 0.074], [2320, 0.012], [2660, 0.012], [2740, 0], [3200, 0], [3280, 0.020], [3560, 0.020], [3640, 0.006], [3740, -0.066], [4440, -0.066], [4540, -0.004], [5010, -0.004], [5080, -0.052], [5210, -0.052], [5280, 0], [8800, 0]],
  widths: [[-420, 10], [640, 9.6], [1600, 9.4], [1690, 8.0], [2240, 8.0], [2320, 8.0], [2680, 8.0], [2730, 8.4], [3180, 8.4], [3250, 8.0], [3560, 8.0], [3680, 9.0], [4480, 9.0], [5100, 9.2], [5240, 10], [8800, 10]],
  pools: [], cuts: [CUT],
  pace: [[0, 66], [760, 67], [920, 76], [1600, 77], [1690, 54], [2240, 55], [2340, 70], [2660, 74], [2760, 78], [3180, 78], [3260, 60], [3540, 61], [3700, 74], [4440, 78], [4560, 60], [5080, 61], [5240, 78], [8800, 78]],
  sectors: [AT.bends, AT.rim],
};
