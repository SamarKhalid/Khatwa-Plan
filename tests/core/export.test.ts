import { describe, expect, it } from 'vitest';
import { encodeDxfText, toDxf } from '@/core/export/dxf';
import { toJson } from '@/core/export/json';
import { addAnnotation, addOpening, move, startPlan } from '@/core/plan';

/** Parses the flat group-code/value list into entities inside ENTITIES. */
function entities(dxf: string): { type: string; codes: [string, string][] }[] {
  const lines = dxf.split('\r\n');
  const out: { type: string; codes: [string, string][] }[] = [];
  let inEntities = false;
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i]!;
    const value = lines[i + 1]!;
    if (code === '2' && value === 'ENTITIES') inEntities = true;
    else if (code === '0' && value === 'ENDSEC') inEntities = false;
    else if (inEntities && code === '0') out.push({ type: value, codes: [] });
    else if (inEntities) out.at(-1)?.codes.push([code, value]);
  }
  return out;
}

const get = (e: { codes: [string, string][] }, code: string) => e.codes.find(([c]) => c === code)?.[1];

describe('DXF export', () => {
  const plan = addOpening(move(move(startPlan(), 'right', 300), 'up', 200.25), {
    id: 'd1',
    type: 'door',
    width: 90,
  });
  const dxf = toDxf(plan);
  const ents = entities(dxf);

  it('declares centimetre units, STYLE/LAYER tables, and ends with EOF', () => {
    expect(dxf).toContain('$INSUNITS\r\n70\r\n5');
    expect(dxf).toContain('arial.ttf');
    expect(dxf).toContain('2\r\nTEXT\r\n');
    expect(dxf).toContain('2\r\nNOTE\r\n');
    expect(dxf.trimEnd().endsWith('EOF')).toBe(true);
    expect(dxf).toContain('\r\n');
  });

  it('exports each wall as a LINE on layer WALL', () => {
    const walls = ents.filter((e) => e.type === 'LINE' && get(e, '8') === 'WALL');
    expect(walls).toHaveLength(2);
    expect(get(walls[1]!, '11')).toBe('300');
    expect(get(walls[1]!, '21')).toBe('200.25');
  });

  it('exports a door as frame lines, a leaf, a swing ARC and a label on layer DOOR', () => {
    const door = ents.filter((e) => get(e, '8') === 'DOOR');
    expect(door.filter((e) => e.type === 'LINE')).toHaveLength(5); // 4 frame + leaf
    const arc = door.find((e) => e.type === 'ARC')!;
    expect(get(arc, '40')).toBe('90');
    expect(get(arc, '50')).toBe('90'); // opening runs up (+Y) = 90°
    expect(get(arc, '51')).toBe('180');
    expect(get(door.find((e) => e.type === 'TEXT')!, '1')).toBe('D 90 cm');
  });

  it('exports mirrored door arcs counter-clockwise and includes opening height/sill labels', () => {
    let p = addOpening(startPlan(), {
      id: 'd-mir',
      type: 'door',
      width: 80,
      height: 215,
      hinge: 'start',
      swing: 'right',
    });
    p = addOpening(p, {
      id: 'w1',
      type: 'window',
      width: 120,
      height: 110,
      sillHeight: 95,
    });
    const out = entities(toDxf(p));
    const doorArc = out.find((e) => e.type === 'ARC' && get(e, '8') === 'DOOR')!;
    // Wall goes right (0°), swing right (-90° = 270°): CCW arc sweeps 270° → 0° (normalized [0, 360))
    expect(get(doorArc, '50')).toBe('270');
    expect(get(doorArc, '51')).toBe('0');

    const doorText = out.find((e) => e.type === 'TEXT' && get(e, '8') === 'DOOR')!;
    expect(get(doorText, '1')).toBe('D 80x215 cm');

    const winText = out.find((e) => e.type === 'TEXT' && get(e, '8') === 'WINDOW')!;
    expect(get(winText, '1')).toBe('W 120x110 S95 cm');
  });

  it('exports TEXT labels and multi-line NOTE pins without raw newlines, encoding Arabic cleanly', () => {
    let p = startPlan();
    p = addAnnotation(p, { id: 't1', kind: 'text', x: 50, y: 60, text: 'مطبخ' });
    p = addAnnotation(p, {
      id: 'n1',
      kind: 'note',
      x: 100,
      y: 120,
      text: 'Line one\nLine two',
      createdAt: 10,
    });
    const raw = toDxf(p);
    const out = entities(raw);

    const textEnt = out.find((e) => e.type === 'TEXT' && get(e, '8') === 'TEXT')!;
    expect(get(textEnt, '1')).toBe(encodeDxfText('مطبخ'));
    expect(get(textEnt, '1')).toContain('\\U+0645');

    const noteCircle = out.find((e) => e.type === 'CIRCLE' && get(e, '8') === 'NOTE');
    expect(noteCircle).toBeDefined();

    const noteTexts = out.filter((e) => e.type === 'TEXT' && get(e, '8') === 'NOTE');
    expect(noteTexts.map((t) => get(t, '1'))).toEqual(['#1', '#1: Line one', 'Line two']);
  });

  it('uses the WINDOW layer for windows', () => {
    const w = entities(toDxf(addOpening(startPlan(), { id: 'w1', type: 'window', width: 120 })));
    expect(w.filter((e) => get(e, '8') === 'WINDOW' && e.type === 'LINE')).toHaveLength(6); // 4 frame + 2 glass
    expect(w.some((e) => e.type === 'ARC')).toBe(false);
  });

  it('never emits exponent notation', () => {
    expect(toDxf(move(startPlan(), 'right', 1e-9))).not.toMatch(/e[-+]\d/i);
  });
});

describe('JSON export', () => {
  it('is versioned (v2) and lossless including annotations', () => {
    let plan = addOpening(move(startPlan(), 'right', 100.5), {
      id: 'w1',
      type: 'window',
      width: 80,
      height: 120,
      sillHeight: 90,
    });
    plan = addAnnotation(plan, { id: 't1', kind: 'text', x: 40, y: 40, text: 'Room' });
    const data = JSON.parse(toJson(plan));
    expect(data).toMatchObject({ format: 'khatwa-plan', version: 2, units: 'cm' });
    expect(data.segments).toEqual(plan.segments);
    expect(data.openings).toEqual(plan.openings);
    expect(data.annotations).toEqual(plan.annotations);
  });
});
