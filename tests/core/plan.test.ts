import { describe, expect, it } from 'vitest';
import {
  MAX_NOTE_LENGTH,
  MAX_TEXT_LENGTH,
  addAnnotation,
  addOpening,
  createPlan,
  fmt,
  isValidHeight,
  isValidLength,
  isValidSill,
  jumpTo,
  move,
  nextDoorOrientation,
  parseOptionalNumber,
  removeAnnotation,
  snap,
  startPlan,
  updateAnnotation,
  updateOpening,
  type DoorOrientation,
} from '@/core/plan';

describe('plan', () => {
  it('ignores drawing until a start point is set', () => {
    const plan = createPlan();
    expect(move(plan, 'right', 100)).toBe(plan);
    expect(addOpening(plan, { id: 'o1', type: 'door', width: 90 })).toBe(plan);
  });

  it('starts at (0,0) facing right with a log entry', () => {
    expect(startPlan()).toMatchObject({ started: true, x: 0, y: 0, dir: 'right' });
    expect(startPlan().log).toEqual([{ kind: 'start', x: 0, y: 0 }]);
  });

  it('moves in each direction (+Y is up)', () => {
    const p = startPlan();
    expect(move(p, 'right', 100)).toMatchObject({ x: 100, y: 0, dir: 'right' });
    expect(move(p, 'left', 100)).toMatchObject({ x: -100, y: 0 });
    expect(move(p, 'up', 50)).toMatchObject({ x: 0, y: 50 });
    expect(move(p, 'down', 50)).toMatchObject({ x: 0, y: -50 });
  });

  it('records walls as segments and does not mutate the previous plan', () => {
    const p0 = startPlan();
    const p1 = move(p0, 'right', 300);
    const p2 = move(p1, 'up', 200.5);
    expect(p0.segments).toHaveLength(0);
    expect(p2.segments).toEqual([
      { x1: 0, y1: 0, x2: 300, y2: 0 },
      { x1: 300, y1: 0, x2: 300, y2: 200.5 },
    ]);
  });

  it('rejects invalid lengths by returning the same instance', () => {
    const p = startPlan();
    for (const bad of [0, -5, NaN, Infinity]) expect(move(p, 'up', bad)).toBe(p);
  });

  it('keeps decimals exact despite floating point (0.1 + 0.2)', () => {
    let p = startPlan();
    p = move(p, 'right', 0.1);
    p = move(p, 'right', 0.2);
    expect(p.x).toBe(0.3);
  });

  it('adds an opening along the current direction and the pen continues from its end', () => {
    let p = move(startPlan(), 'up', 100);
    p = addOpening(p, {
      id: 'd1',
      type: 'door',
      width: 90,
      height: 210,
      hinge: 'end',
      swing: 'right',
    });
    expect(p.openings).toEqual([
      {
        id: 'd1',
        type: 'door',
        width: 90,
        height: 210,
        sillHeight: null,
        hinge: 'end',
        swing: 'right',
        x1: 0,
        y1: 100,
        x2: 0,
        y2: 190,
      },
    ]);
    expect(p).toMatchObject({ x: 0, y: 190 });
    expect(p.segments).toHaveLength(1);
  });

  it('rejects duplicate opening IDs or invalid height/sill', () => {
    const p = addOpening(startPlan(), { id: 'o1', type: 'window', width: 100 });
    expect(addOpening(p, { id: 'o1', type: 'door', width: 90 })).toBe(p);
    expect(addOpening(p, { id: 'o2', type: 'door', width: 90, height: -10 })).toBe(p);
    expect(addOpening(p, { id: 'o3', type: 'window', width: 90, sillHeight: -1 })).toBe(p);
    // Sill height of 0 is valid for floor-to-ceiling windows
    expect(addOpening(p, { id: 'o4', type: 'window', width: 90, sillHeight: 0 }).openings).toHaveLength(2);
  });

  it('updates opening height, sill, and door mirror cleanly', () => {
    let p = addOpening(startPlan(), { id: 'w1', type: 'window', width: 120 });
    p = updateOpening(p, 'w1', { height: 110, sillHeight: 95 });
    expect(p.openings[0]).toMatchObject({ height: 110, sillHeight: 95 });
    // No-op returns same reference
    expect(updateOpening(p, 'w1', { height: 110 })).toBe(p);
    expect(updateOpening(p, 'missing', { height: 110 })).toBe(p);
    expect(updateOpening(p, 'w1', { height: -5 })).toBe(p);
  });

  it('cycles through all 4 door mirror orientations', () => {
    const seen = new Set<string>();
    let cur: DoorOrientation = { hinge: 'start', swing: 'left' };
    for (let i = 0; i < 4; i++) {
      seen.add(`${cur.hinge}-${cur.swing}`);
      cur = nextDoorOrientation(cur.hinge, cur.swing);
    }
    expect(seen.size).toBe(4);
    expect(cur).toEqual({ hinge: 'start', swing: 'left' });
  });

  it('jumps pen without drawing a wall and preserves existing annotations on idle start', () => {
    let p = addAnnotation(createPlan(), { id: 't1', kind: 'text', x: 10, y: 20, text: 'Hall' });
    p = jumpTo(p, 150, -40);
    expect(p.started).toBe(true);
    expect(p).toMatchObject({ x: 150, y: -40 });
    expect(p.segments).toHaveLength(0);
    expect(p.annotations).toHaveLength(1);

    p = move(p, 'up', 100);
    expect(p.segments).toEqual([{ x1: 150, y1: -40, x2: 150, y2: 60 }]);
    // Jumping to same position or NaN is a no-op
    expect(jumpTo(p, 150, 60)).toBe(p);
    expect(jumpTo(p, NaN, 0)).toBe(p);
  });

  it('adds, updates, validates, and removes annotations (texts and notes)', () => {
    let p = createPlan();
    p = addAnnotation(p, { id: 't1', kind: 'text', x: 10, y: 20, text: '  Kitchen  ' });
    expect(p.annotations).toEqual([{ id: 't1', kind: 'text', x: 10, y: 20, text: 'Kitchen' }]);

    p = addAnnotation(p, { id: 'n1', kind: 'note', x: 50, y: 60, text: 'Check beam', createdAt: 1000 });
    expect(p.annotations).toHaveLength(2);

    // Validation & duplicate guards
    expect(addAnnotation(p, { id: 't1', kind: 'text', x: 0, y: 0, text: 'Dup' })).toBe(p);
    expect(addAnnotation(p, { id: 't2', kind: 'text', x: 0, y: 0, text: '   ' })).toBe(p);
    expect(
      addAnnotation(p, { id: 't3', kind: 'text', x: 0, y: 0, text: 'x'.repeat(MAX_TEXT_LENGTH + 1) }),
    ).toBe(p);
    expect(
      addAnnotation(p, {
        id: 'n2',
        kind: 'note',
        x: 0,
        y: 0,
        text: 'x'.repeat(MAX_NOTE_LENGTH + 1),
        createdAt: 1,
      }),
    ).toBe(p);

    p = updateAnnotation(p, 't1', { text: 'Dining' });
    expect(p.annotations[0]?.text).toBe('Dining');
    expect(updateAnnotation(p, 't1', { text: 'Dining' })).toBe(p);

    // Moving only coordinates logs 'move'
    p = updateAnnotation(p, 't1', { x: 80, y: 90 });
    expect(p.annotations[0]).toMatchObject({ x: 80, y: 90, text: 'Dining' });
    expect(p.log.at(-1)).toEqual({ kind: 'annotation', annotation: 'text', action: 'move' });

    p = removeAnnotation(p, 'n1');
    expect(p.annotations).toHaveLength(1);
    expect(removeAnnotation(p, 'missing')).toBe(p);
  });

  it('logs structured entries', () => {
    let p = move(startPlan(), 'left', 40);
    p = addOpening(p, { id: 'w1', type: 'window', width: 120 });
    p = jumpTo(p, 10, 10);
    p = addAnnotation(p, { id: 't1', kind: 'text', x: 0, y: 0, text: 'Room' });
    expect(p.log.slice(1)).toEqual([
      { kind: 'move', dir: 'left', length: 40 },
      { kind: 'opening', type: 'window', width: 120 },
      { kind: 'jump', x: 10, y: 10 },
      { kind: 'annotation', annotation: 'text', action: 'add' },
    ]);
  });

  it('helpers', () => {
    expect(isValidLength(1)).toBe(true);
    expect(isValidLength('1')).toBe(false);
    expect(isValidHeight(null)).toBe(true);
    expect(isValidHeight(210)).toBe(true);
    expect(isValidHeight(0)).toBe(false);
    expect(isValidSill(null)).toBe(true);
    expect(isValidSill(0)).toBe(true);
    expect(isValidSill(-1)).toBe(false);
    expect(parseOptionalNumber(90)).toBe(90);
    expect(parseOptionalNumber(' 125.5 ')).toBe(125.5);
    expect(parseOptionalNumber('')).toBeNull();
    expect(parseOptionalNumber(null)).toBeNull();
    expect(parseOptionalNumber(undefined)).toBeNull();
    expect(parseOptionalNumber(NaN)).toBe('invalid');
    expect(parseOptionalNumber('abc')).toBe('invalid');
    expect(snap(0.30000000000000004)).toBe(0.3);
    expect(fmt(125.256)).toBe('125.26');
    expect(fmt(100)).toBe('100');
    expect(fmt(2.5)).toBe('2.5');
  });
});
