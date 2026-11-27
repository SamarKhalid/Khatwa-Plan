import { openingShape } from '../geometry';
import { fmt, type Opening, type Plan, type Point } from '../plan';

/** DXF number: plain decimal, no exponent notation, trimmed. */
const n = (value: number): string => Number(value.toFixed(6)).toString();
const norm360 = (deg: number): number => ((deg % 360) + 360) % 360;

/** Wall thickness used to draw door/window frames, in cm. */
const OPENING_THICKNESS_CM = 20;
/** Radius of exported note pin circles, in cm. */
const NOTE_PIN_RADIUS_CM = 12;
/** Text style name registered in the TABLES section (backed by Arial for Unicode/Arabic). */
const UNICODE_STYLE = 'KHATWA';

/**
 * Encodes a string safely for ASCII DXF `TEXT` entities:
 *  - Strips control characters (raw CR/LF would corrupt DXF's pair-per-line format).
 *  - Encodes non-ASCII characters (such as Arabic) as AutoCAD `\U+XXXX` Unicode escapes.
 *  - Pure ASCII strings pass through unchanged.
 */
export function encodeDxfText(raw: string): string {
  const clean = raw.replace(/[\r\n\t]+/g, ' ').trim();
  let out = '';
  for (const ch of clean) {
    const code = ch.codePointAt(0)!;
    if (code >= 32 && code <= 126) {
      out += ch;
    } else if (code <= 0xffff) {
      out += `\\U+${code.toString(16).toUpperCase().padStart(4, '0')}`;
    } else {
      // Surrogate pair for code points above BMP (rare, e.g. emoji) -> replace safely.
      out += '?';
    }
  }
  return out;
}

/** Builds the DXF label text for an opening, e.g. `D 90x210 cm` or `W 120x100 (S90) cm`. */
function openingDxfLabel(o: Opening): string {
  const prefix = o.type === 'door' ? 'D' : 'W';
  let size = fmt(o.width);
  if (o.height !== null) size += `x${fmt(o.height)}`;
  if (o.sillHeight !== null) size += ` S${fmt(o.sillHeight)}`;
  return `${prefix} ${size} cm`;
}

/** Layer definitions (AutoCAD ACI colors: 7 white/dark, 30 orange, 4 cyan, 3 green, 2 yellow). */
const LAYERS: readonly { name: string; color: number }[] = [
  { name: 'WALL', color: 7 },
  { name: 'DOOR', color: 30 },
  { name: 'WINDOW', color: 4 },
  { name: 'TEXT', color: 3 },
  { name: 'NOTE', color: 2 },
];

/**
 * ASCII DXF (Release 12 compatible, units: centimetres) with layers:
 * `WALL`, `DOOR`, `WINDOW`, `TEXT` (free labels) and `NOTE` (numbered pins + note lines).
 * Includes a `STYLE` table pointing to `arial.ttf` so Unicode/Arabic `\U+XXXX` escapes render.
 */
export function toDxf(plan: Pick<Plan, 'segments' | 'openings' | 'annotations'>): string {
  const rows: string[] = [
    // HEADER: centimetre insertion units ($INSUNITS = 5)
    '0', 'SECTION', '2', 'HEADER',
    '9', '$INSUNITS', '70', '5',
    '0', 'ENDSEC',

    // TABLES: Unicode-friendly text style + CAD layers
    '0', 'SECTION', '2', 'TABLES',
    '0', 'TABLE', '2', 'STYLE', '70', '1',
    '0', 'STYLE',
    '2', UNICODE_STYLE,
    '70', '0',
    '40', '0',
    '41', '1',
    '50', '0',
    '71', '0',
    '42', '10',
    '3', 'arial.ttf',
    '4', '',
    '0', 'ENDTAB',
    '0', 'TABLE', '2', 'LAYER', '70', String(LAYERS.length),
  ];

  for (const layer of LAYERS) {
    rows.push('0', 'LAYER', '2', layer.name, '70', '0', '62', String(layer.color), '6', 'CONTINUOUS');
  }
  rows.push('0', 'ENDTAB', '0', 'ENDSEC');

  // ENTITIES
  rows.push('0', 'SECTION', '2', 'ENTITIES');

  const line = (layer: string, a: Point, b: Point) =>
    rows.push('0', 'LINE', '8', layer, '10', n(a.x), '20', n(a.y), '30', '0', '11', n(b.x), '21', n(b.y), '31', '0');

  const dxfText = (layer: string, x: number, y: number, height: number, value: string) => {
    const encoded = encodeDxfText(value);
    if (!encoded) return;
    rows.push(
      '0', 'TEXT', '8', layer,
      '7', UNICODE_STYLE,
      '10', n(x), '20', n(y), '30', '0',
      '40', n(height),
      '1', encoded,
    );
  };

  for (const s of plan.segments) line('WALL', { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 });

  for (const o of plan.openings) {
    const layer = o.type === 'door' ? 'DOOR' : 'WINDOW';
    const shape = openingShape(o, OPENING_THICKNESS_CM);

    shape.rect.forEach((p, i) => line(layer, p, shape.rect[(i + 1) % 4]!));
    if (shape.leaf) line(layer, shape.leaf[0], shape.leaf[1]);
    if (shape.arc && shape.arcStartDeg !== undefined && shape.arcEndDeg !== undefined) {
      // DXF arcs always run counter-clockwise from 50 (start) to 51 (end); the geometry module
      // already picked the right edges for mirrored doors.
      rows.push(
        '0', 'ARC', '8', layer,
        '10', n(shape.hinge.x), '20', n(shape.hinge.y), '30', '0',
        '40', n(shape.w),
        '50', n(norm360(shape.arcStartDeg)), '51', n(norm360(shape.arcEndDeg)),
      );
    }
    shape.glass?.forEach(([a, b]) => line(layer, a, b));

    dxfText(layer, (o.x1 + o.x2) / 2, (o.y1 + o.y2) / 2, 10, openingDxfLabel(o));
  }

  let noteIndex = 0;
  for (const a of plan.annotations) {
    if (a.kind === 'text') {
      dxfText('TEXT', a.x, a.y, 14, a.text);
      continue;
    }

    // Export note as a numbered pin circle + stacked lines of text on the NOTE layer.
    const index = ++noteIndex;
    rows.push(
      '0', 'CIRCLE', '8', 'NOTE',
      '10', n(a.x), '20', n(a.y), '30', '0',
      '40', n(NOTE_PIN_RADIUS_CM),
    );
    dxfText('NOTE', a.x, a.y, 10, `#${index}`);

    const lines = a.text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    lines.forEach((content, lineIdx) => {
      dxfText('NOTE', a.x + NOTE_PIN_RADIUS_CM + 6, a.y - lineIdx * 16, 10, `${lineIdx === 0 ? `#${index}: ` : ''}${content}`);
    });
  }

  rows.push('0', 'ENDSEC', '0', 'EOF');
  return rows.join('\r\n') + '\r\n';
}
