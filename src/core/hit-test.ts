/**
 * Hit-testing & snapping — answers "what is under the user's finger?".
 *
 * Pure world-space maths (centimetres). The UI converts a screen tolerance (pixels) into
 * centimetres (`px / viewport.scale`) before calling, so touch targets feel identical at any zoom.
 */
import { openingShape } from './geometry';
import type { Annotation, Opening, Plan, Point } from './plan';

/** What a tap landed on. */
export type HitTarget =
  | { kind: 'annotation'; id: string; annotation: Annotation['kind'] }
  | { kind: 'opening'; id: string };

/** Half extents (cm) of a rendered text label, centred on its anchor point. */
export interface TextExtent {
  halfWidth: number;
  halfHeight: number;
}

export interface HitTestOptions {
  /** Search radius in cm. */
  tolerance: number;
  /**
   * Measures a text label in cm. The renderer knows the real font metrics, so it should pass
   * one; the default is a rough estimate suitable for tests.
   */
  measureText?: (text: string) => TextExtent;
}

const defaultMeasure = (text: string): TextExtent => ({
  halfWidth: Math.max(10, text.length * 4),
  halfHeight: 8,
});

/** Shortest distance from point `p` to the segment a→b. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  // Projection factor of p on the segment, clamped to the segment ends.
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * True when `p` lies inside a door's swing quarter-circle, so users can tap the big swing area
 * instead of hunting for the thin wall line. The quarter is bounded by the closed direction
 * (hinge → arc start) and the open leaf (hinge → leaf tip).
 */
function isInsideDoorSwing(o: Opening, p: Point): boolean {
  const shape = openingShape(o, 0);
  const closedEnd = shape.arc?.[0];
  const leafTip = shape.leaf?.[1];
  if (!closedEnd || !leafTip) return false;
  const vx = p.x - shape.hinge.x;
  const vy = p.y - shape.hinge.y;
  const dot = (q: Point) => vx * (q.x - shape.hinge.x) + vy * (q.y - shape.hinge.y);
  return Math.hypot(vx, vy) <= shape.w && dot(closedEnd) >= 0 && dot(leafTip) >= 0;
}

/**
 * Finds the top-most item at `p`. Priority mirrors the visual stacking order:
 * notes (pins) → text labels → doors/windows. Within a group the closest item wins.
 */
export function hitTest(plan: Plan, p: Point, options: HitTestOptions): HitTarget | null {
  const { tolerance } = options;
  const measure = options.measureText ?? defaultMeasure;

  // 1) Notes: round pins.
  let best: { target: HitTarget; d: number } | null = null;
  for (const a of plan.annotations) {
    if (a.kind !== 'note') continue;
    const d = Math.hypot(p.x - a.x, p.y - a.y);
    if (d <= tolerance && (!best || d < best.d)) {
      best = { target: { kind: 'annotation', id: a.id, annotation: 'note' }, d };
    }
  }
  if (best) return best.target;

  // 2) Text labels: rectangle around the centred text, grown by the tolerance.
  for (const a of plan.annotations) {
    if (a.kind !== 'text') continue;
    const { halfWidth, halfHeight } = measure(a.text);
    const ox = Math.abs(p.x - a.x);
    const oy = Math.abs(p.y - a.y);
    if (ox <= halfWidth + tolerance && oy <= halfHeight + tolerance) {
      const d = Math.hypot(ox, oy);
      if (!best || d < best.d) best = { target: { kind: 'annotation', id: a.id, annotation: 'text' }, d };
    }
  }
  if (best) return best.target;

  // 3) Doors/windows: distance to the opening axis, and to the door swing area.
  for (const o of plan.openings) {
    let d = distanceToSegment(p, { x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 });
    if (o.type === 'door' && isInsideDoorSwing(o, p)) d = Math.min(d, tolerance);
    if (d <= tolerance && (!best || d < best.d)) best = { target: { kind: 'opening', id: o.id }, d };
  }
  return best?.target ?? null;
}

/** Every corner a user may want to continue drawing from: wall/opening endpoints and the pen. */
export function planVertices(plan: Plan): Point[] {
  const points: Point[] = [];
  for (const s of plan.segments) points.push({ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 });
  for (const o of plan.openings) points.push({ x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 });
  if (plan.started) points.push({ x: plan.x, y: plan.y });
  return points;
}

/** Closest existing vertex within `tolerance` cm, or `null`. */
export function nearestVertex(plan: Plan, p: Point, tolerance: number): Point | null {
  let best: Point | null = null;
  let bestD = tolerance;
  for (const v of planVertices(plan)) {
    const d = Math.hypot(p.x - v.x, p.y - v.y);
    if (d <= bestD) {
      best = v;
      bestD = d;
    }
  }
  return best;
}

/** Rounds a point to the nearest whole centimetre (normalising -0 to 0). */
export function roundToCm(p: Point): Point {
  return { x: Math.round(p.x) + 0, y: Math.round(p.y) + 0 };
}

/**
 * Snap rule for "move pen": prefer an existing corner (most common intent: continue from a
 * corner), otherwise round to 1 cm. `snapped` tells the UI to highlight the corner.
 */
export function snapPenTarget(
  plan: Plan,
  p: Point,
  tolerance: number,
): { point: Point; snapped: boolean } {
  const vertex = nearestVertex(plan, p, tolerance);
  return vertex ? { point: vertex, snapped: true } : { point: roundToCm(p), snapped: false };
}
