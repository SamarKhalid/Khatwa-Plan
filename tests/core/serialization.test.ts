import { describe, expect, it } from 'vitest';
import {
  MAX_TEXT_LENGTH,
  addAnnotation,
  addOpening,
  jumpTo,
  move,
  startPlan,
} from '@/core/plan';
import {
  PLAN_SCHEMA_VERSION,
  deserializePlan,
  hasContent,
  InvalidPlanDataError,
  planStats,
  serializePlan,
} from '@/core/serialization';

describe('serialization', () => {
  it('detects if plan has content (including annotation-only sheets)', () => {
    const empty = startPlan();
    expect(hasContent(empty)).toBe(false);

    const withWall = move(startPlan(), 'right', 100);
    expect(hasContent(withWall)).toBe(true);

    const withOpening = addOpening(startPlan(), { id: 'd1', type: 'door', width: 90 });
    expect(hasContent(withOpening)).toBe(true);

    const withNote = addAnnotation(startPlan(), {
      id: 'n1',
      kind: 'note',
      x: 0,
      y: 0,
      text: 'Remember ceiling height',
      createdAt: 123,
    });
    expect(hasContent(withNote)).toBe(true);
  });

  it('calculates plan statistics accurately including texts and notes', () => {
    let p = move(startPlan(), 'right', 300);
    p = move(p, 'up', 400);
    p = addOpening(p, { id: 'w1', type: 'window', width: 120 });
    p = addAnnotation(p, { id: 't1', kind: 'text', x: 50, y: 50, text: 'Room' });
    p = addAnnotation(p, { id: 'n1', kind: 'note', x: 10, y: 10, text: 'Note 1', createdAt: 1 });
    p = addAnnotation(p, { id: 'n2', kind: 'note', x: 20, y: 20, text: 'Note 2', createdAt: 2 });

    const stats = planStats(p);
    expect(stats.wallCount).toBe(2);
    expect(stats.openingCount).toBe(1);
    expect(stats.wallLengthCm).toBe(700);
    expect(stats.textCount).toBe(1);
    expect(stats.noteCount).toBe(2);
  });

  it('serializes and deserializes a v2 plan with full fidelity', () => {
    let original = move(startPlan(), 'right', 250.5);
    original = addOpening(original, {
      id: 'd1',
      type: 'door',
      width: 90,
      height: 210,
      hinge: 'end',
      swing: 'right',
    });
    original = jumpTo(original, 0, 100);
    original = move(original, 'up', 180);
    original = addOpening(original, {
      id: 'w1',
      type: 'window',
      width: 120,
      height: 110,
      sillHeight: 95,
    });
    original = addAnnotation(original, { id: 't1', kind: 'text', x: 50, y: 50, text: 'مطبخ' });
    original = addAnnotation(original, {
      id: 'n1',
      kind: 'note',
      x: 10,
      y: 20,
      text: 'Long site note',
      createdAt: 1700000000000,
    });

    const serialized = serializePlan(original);
    expect(serialized.schema).toBe(PLAN_SCHEMA_VERSION);

    const restored = deserializePlan(serialized);
    expect(restored).toEqual(original);
  });

  it('automatically migrates v1 plans to v2 without losing geometry', () => {
    const v1Document = {
      schema: 1,
      started: true,
      x: 190,
      y: 0,
      dir: 'right',
      segments: [{ x1: 0, y1: 0, x2: 100, y2: 0 }],
      openings: [{ type: 'door', width: 90, x1: 100, y1: 0, x2: 190, y2: 0 }],
      log: [{ kind: 'start' }, { kind: 'move', dir: 'right', length: 100 }, { kind: 'opening', type: 'door', width: 90 }],
    };

    const migrated = deserializePlan(v1Document);
    expect(migrated.openings).toEqual([
      {
        id: 'o-1',
        type: 'door',
        width: 90,
        height: null,
        sillHeight: null,
        hinge: 'start',
        swing: 'left',
        x1: 100,
        y1: 0,
        x2: 190,
        y2: 0,
      },
    ]);
    expect(migrated.annotations).toEqual([]);
    expect(migrated.log[0]).toEqual({ kind: 'start', x: 0, y: 0 });
  });

  it('rejects invalid, duplicate, or oversized plan payloads', () => {
    expect(() => deserializePlan(null)).toThrow(InvalidPlanDataError);
    expect(() => deserializePlan({ schema: 999 })).toThrow(InvalidPlanDataError);
    expect(() => deserializePlan({ schema: 2, started: 'yes' })).toThrow(InvalidPlanDataError);
    expect(() =>
      deserializePlan({
        schema: 2,
        started: true,
        x: 0,
        y: 0,
        dir: 'invalid',
        segments: [],
        openings: [],
        annotations: [],
        log: [],
      }),
    ).toThrow(InvalidPlanDataError);

    // Oversized text annotation
    expect(() =>
      deserializePlan({
        schema: 2,
        started: true,
        x: 0,
        y: 0,
        dir: 'right',
        segments: [],
        openings: [],
        annotations: [
          { id: 't1', kind: 'text', x: 0, y: 0, text: 'a'.repeat(MAX_TEXT_LENGTH + 1) },
        ],
        log: [],
      }),
    ).toThrow(InvalidPlanDataError);

    // Duplicate opening id
    expect(() =>
      deserializePlan({
        schema: 2,
        started: true,
        x: 0,
        y: 0,
        dir: 'right',
        segments: [],
        openings: [
          { id: 'dup', type: 'door', width: 90, height: null, sillHeight: null, hinge: 'start', swing: 'left', x1: 0, y1: 0, x2: 90, y2: 0 },
          { id: 'dup', type: 'door', width: 90, height: null, sillHeight: null, hinge: 'start', swing: 'left', x1: 90, y1: 0, x2: 180, y2: 0 },
        ],
        annotations: [],
        log: [],
      }),
    ).toThrow(InvalidPlanDataError);
  });
});
