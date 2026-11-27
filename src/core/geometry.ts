import type { Opening, Point } from './plan';

/**
 * Drawable geometry of a door/window. Shared by the canvas renderer and the DXF exporter so
 * both outputs always match exactly.
 */
export interface OpeningShape {
  /** Opening length along the wall. */
  w: number;
  /** Door only: the pivot point of the leaf. */
  hinge: Point;
  /** Closed rectangle outline (4 corners) representing the wall frame. */
  rect: Point[];
  /** Door only: the open leaf line (hinge → leaf tip). */
  leaf?: [Point, Point];
  /** Door only: the swing arc as a polyline (for the canvas). */
  arc?: Point[];
  /**
   * Door only: the swing arc as CAD angles in degrees, counter-clockwise from +X.
   * DXF ARC entities are ALWAYS drawn counter-clockwise from start to end, so mirrored doors
   * swap which edge is the start — this is computed here once.
   */
  arcStartDeg?: number;
  arcEndDeg?: number;
  /** Window only: two glass lines. */
  glass?: [Point, Point][];
}

const ARC_STEPS = 16;
const toDeg = (rad: number): number => (rad * 180) / Math.PI;

/**
 * Builds the geometry of an opening for a wall thickness `t`.
 *
 * Local frame (all maths happens here, then is mapped back to world coordinates):
 *  - `u` = unit vector along the opening (start → end),
 *  - `n` = unit normal, `u` rotated 90° counter-clockwise (= the LEFT side when walking along u).
 *
 * Door mirroring:
 *  - `hinge: 'start' | 'end'`  → the leaf pivots at the start or end of the opening;
 *  - `swing: 'left' | 'right'` → the leaf opens into the left (+n) or right (−n) side.
 */
export function openingShape(o: Opening, t: number): OpeningShape {
  const dx = o.x2 - o.x1;
  const dy = o.y2 - o.y1;
  const w = Math.hypot(dx, dy) || 1;
  const ux = dx / w;
  const uy = dy / w;
  const nx = -uy;
  const ny = ux;
  const h = t / 2;

  /** Local (a along u, b along n) → world point. */
  const P = (a: number, b: number): Point => ({
    x: o.x1 + ux * a + nx * b,
    y: o.y1 + uy * a + ny * b,
  });

  const shape: OpeningShape = {
    w,
    hinge: { x: o.x1, y: o.y1 },
    rect: [P(0, -h), P(w, -h), P(w, h), P(0, h)],
  };

  if (o.type === 'door') {
    // a0: hinge position along the opening; su: direction from the hinge towards the other end;
    // sn: side of the wall the leaf swings into.
    const a0 = o.hinge === 'end' ? w : 0;
    const su = o.hinge === 'end' ? -1 : 1;
    const sn = o.swing === 'right' ? -1 : 1;

    shape.hinge = P(a0, 0);
    shape.leaf = [P(a0, 0), P(a0, sn * w)];
    shape.arc = Array.from({ length: ARC_STEPS + 1 }, (_, i) => {
      const q = ((Math.PI / 2) * i) / ARC_STEPS;
      return P(a0 + su * Math.cos(q) * w, sn * Math.sin(q) * w);
    });

    // The arc spans the 90° between the closed position (su·u) and the open leaf (sn·n).
    // cross(su·u, sn·n) = su·sn, so when su·sn > 0 going CCW from su·u reaches sn·n; otherwise
    // the CCW sweep starts at sn·n.
    const closedDeg = toDeg(Math.atan2(su * uy, su * ux));
    const openDeg = toDeg(Math.atan2(sn * ny, sn * nx));
    const start = su * sn > 0 ? closedDeg : openDeg;
    shape.arcStartDeg = start;
    shape.arcEndDeg = start + 90;
  } else {
    shape.glass = [
      [P(0, -h / 3), P(w, -h / 3)],
      [P(0, h / 3), P(w, h / 3)],
    ];
  }
  return shape;
}
