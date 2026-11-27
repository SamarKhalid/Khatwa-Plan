import { describe, expect, it } from 'vitest';
import { openingShape } from '@/core/geometry';
import {
  DIRECTIONS,
  DOOR_ORIENTATIONS,
  addOpening,
  move,
  startPlan,
  type Direction,
} from '@/core/plan';

const toRad = (deg: number) => (deg * Math.PI) / 180;

describe('openingShape — all 4 mirror orientations across all 4 wall directions', () => {
  const cases: { dir: Direction; hinge: 'start' | 'end'; swing: 'left' | 'right' }[] = [];
  for (const dir of DIRECTIONS) {
    for (const { hinge, swing } of DOOR_ORIENTATIONS) {
      cases.push({ dir, hinge, swing });
    }
  }

  it.each(cases)(
    'produces consistent hinge, 90° leaf, and CCW DXF arc for dir=$dir hinge=$hinge swing=$swing',
    ({ dir, hinge, swing }) => {
      const width = 90;
      const plan = addOpening(move(startPlan(), dir, 100), {
        id: 'd1',
        type: 'door',
        width,
        hinge,
        swing,
      });
      const o = plan.openings[0]!;
      const shape = openingShape(o, 20);

      // Hinge sits at the chosen end of the opening.
      const expectedHinge = hinge === 'start' ? { x: o.x1, y: o.y1 } : { x: o.x2, y: o.y2 };
      expect(shape.hinge.x).toBeCloseTo(expectedHinge.x, 6);
      expect(shape.hinge.y).toBeCloseTo(expectedHinge.y, 6);

      // Leaf starts at hinge, has length == width, and is perpendicular to the wall.
      expect(shape.leaf).toBeDefined();
      const [l0, l1] = shape.leaf!;
      expect(l0.x).toBeCloseTo(shape.hinge.x, 6);
      expect(l0.y).toBeCloseTo(shape.hinge.y, 6);
      const leafDx = l1.x - l0.x;
      const leafDy = l1.y - l0.y;
      expect(Math.hypot(leafDx, leafDy)).toBeCloseTo(width, 6);
      const wallDx = o.x2 - o.x1;
      const wallDy = o.y2 - o.y1;
      expect(leafDx * wallDx + leafDy * wallDy).toBeCloseTo(0, 6);

      // DXF arc sweeps exactly 90° CCW, and its two endpoints match the closed wall edge and leaf tip.
      expect(shape.arcStartDeg).toBeDefined();
      expect(shape.arcEndDeg).toBeDefined();
      expect(shape.arcEndDeg! - shape.arcStartDeg!).toBeCloseTo(90, 6);

      const pStart = {
        x: shape.hinge.x + width * Math.cos(toRad(shape.arcStartDeg!)),
        y: shape.hinge.y + width * Math.sin(toRad(shape.arcStartDeg!)),
      };
      const pEnd = {
        x: shape.hinge.x + width * Math.cos(toRad(shape.arcEndDeg!)),
        y: shape.hinge.y + width * Math.sin(toRad(shape.arcEndDeg!)),
      };
      const otherEnd = hinge === 'start' ? { x: o.x2, y: o.y2 } : { x: o.x1, y: o.y1 };

      // One endpoint must equal the leaf tip and the other must equal the opposite jamb.
      const matchesA =
        Math.hypot(pStart.x - otherEnd.x, pStart.y - otherEnd.y) < 1e-4 &&
        Math.hypot(pEnd.x - l1.x, pEnd.y - l1.y) < 1e-4;
      const matchesB =
        Math.hypot(pEnd.x - otherEnd.x, pEnd.y - otherEnd.y) < 1e-4 &&
        Math.hypot(pStart.x - l1.x, pStart.y - l1.y) < 1e-4;
      expect(matchesA || matchesB).toBe(true);
    },
  );
});

