import { describe, expect, it } from 'vitest';
import { hitTest, nearestVertex, snapPenTarget } from '@/core/hit-test';
import { addAnnotation, addOpening, move, startPlan } from '@/core/plan';

describe('hit-test and snapping', () => {
  it('prioritizes note pins over text labels over openings', () => {
    let p = move(startPlan(), 'right', 100);
    p = addOpening(p, { id: 'd1', type: 'door', width: 90 });
    p = addAnnotation(p, { id: 't1', kind: 'text', x: 145, y: 0, text: 'Door' });
    p = addAnnotation(p, { id: 'n1', kind: 'note', x: 145, y: 0, text: 'Check hinge', createdAt: 1 });

    // All three overlap at (145, 0): note wins
    expect(hitTest(p, { x: 145, y: 0 }, { tolerance: 15 })).toEqual({
      kind: 'annotation',
      id: 'n1',
      annotation: 'note',
    });

    // Tapping outside note radius but inside text box hits text
    expect(hitTest(p, { x: 162, y: 0 }, { tolerance: 10 })).toEqual({
      kind: 'annotation',
      id: 't1',
      annotation: 'text',
    });

    // Tapping inside door swing area (even mirrored) selects the door
    let mirrored = addOpening(startPlan(), {
      id: 'd2',
      type: 'door',
      width: 100,
      hinge: 'end',
      swing: 'right',
    });
    expect(hitTest(mirrored, { x: 75, y: -45 }, { tolerance: 5 })).toEqual({
      kind: 'opening',
      id: 'd2',
    });
  });

  it('snaps Move Pen to nearby corners or rounds to 1 cm otherwise', () => {
    const p = move(move(startPlan(), 'right', 200), 'up', 150);
    expect(nearestVertex(p, { x: 196, y: 4 }, 10)).toEqual({ x: 200, y: 0 });
    expect(snapPenTarget(p, { x: 196, y: 4 }, 10)).toEqual({
      point: { x: 200, y: 0 },
      snapped: true,
    });

    // Far from any corner: rounds to nearest whole cm
    expect(snapPenTarget(p, { x: 42.6, y: -17.3 }, 10)).toEqual({
      point: { x: 43, y: -17 },
      snapped: false,
    });
  });
});

