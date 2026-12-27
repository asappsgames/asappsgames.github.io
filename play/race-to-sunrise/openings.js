// What the flight at the opening of each road shows (flight.js): eye and aim, each [from, to] as [metre of the road, metres to the right of its middle, metres above it], and the angle of the lens. All of it lies ahead of the car and is seen in the direction of driving.
// down: [metres behind the grid, metres above it, metres to the right] where the camera comes out of the cloud.
const S = (eye, aim, fov = 50, more = {}) => ({ eye, aim, fov, ...more });
/** Along the road from metre a to metre b, from height h to height i and a little from the left to the right, looking `far` metres ahead. tall: how many metres further to the right the camera looks on a tall phone, which shows less of the sides. */
const A = (a, b, h = 26, i = 22, tall = 0, far = 150, fov = 50) => S([[a, -4, h], [b, 4, i]], [[a + far, 0, 5], [b + far, 0, 5]], fov, { tall });
export const OPENINGS = {
  r1: A(3472, 3595), r1b: A(2295, 2425), r2: A(3440, 3570, 27, 20), r2b: A(3830, 3955, 24, 18), r3: A(4205, 4335), r3b: A(765, 890, 29, 24), r4: A(3805, 3935, 27, 20), r4b: A(2320, 2450, 28, 24),
  r5: A(3400, 3525, 28, 22), r5b: A(1165, 1285, 28, 24, 32), r6: A(2690, 2800, 26, 20), r6b: { ...A(462, 550, 28, 24), down: [21, 12, 0] }, r7: A(3440, 3565), r7b: A(2290, 2400, 30, 25), r8: A(4205, 4335), r8b: A(-1885, -1760, 29, 25),
  r9: S([[4530, -9, 30], [4640, -5, 16]], [[5080, 24, 54], [5080, 34, 70]], 46, { tall: 13 }),
  r10b: S([[1722, -15, 12], [1812, -9, 9]], [[2010, 0, -4], [2060, 0, -12]], 52),
  r9b: S([[2705, 7, 25], [2850, 2, 11]], [[3190, 0, 15], [3310, 0, 24]], 48),
  r12b: S([[1105, -9, 27], [1225, -4, 15]], [[1429, 0, 27], [1429, 0, 30]], 50),
  r12: S([[4796, -5, 12], [4952, 3, 32]], [[5150, 0, 8], [5300, 0, 22]], 52),
  r11b: S([[-1500, -5, 16], [-1385, 2, 9]], [[-1236, 36, 34], [-1236, 36, 42]], 46),
  r11: S([[3085, -6, 27], [3215, 3, 17]], [[3610, 62, 34], [3610, 62, 38]], 40, { tall: 6 }),
  r10: S([[668, -46, 27], [806, -27, 13]], [[900, 0, 5], [980, 0, 4]], 50),
};
/** For a road that has none yet: over its middle. */
export const plainOpening = (road) => { const s = road.start + (road.finish - road.start) * 0.5; return A(s, s + 80, 26, 20); };
