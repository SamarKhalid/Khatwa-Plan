import {
  DIRECTIONS,
  MAX_HEIGHT_CM,
  isValidAnnotationText,
  isValidHeight,
  isValidLength,
  isValidSill,
  snap,
  type Annotation,
  type Direction,
  type DoorHinge,
  type DoorSwing,
  type LogEntry,
  type Opening,
  type OpeningType,
  type Plan,
  type Segment,
} from './plan';

/**
 * Persistence format of a plan.
 *
 * VERSIONING RULES (important for multiple app versions living side by side):
 *  1. Bump `PLAN_SCHEMA_VERSION` whenever the stored shape changes.
 *  2. Add a `migrateVxToVy()` step below — old documents are upgraded IN MEMORY on read and
 *     rewritten in the new shape the next time the user saves. No database scripts are needed.
 *
 * History:
 *  - v1: walls + doors/windows (no IDs).
 *  - v2: opening `id`, `height`, `sillHeight`, door `hinge`/`swing`, `annotations`,
 *        and the `start` log entry records its coordinates.
 */
export const PLAN_SCHEMA_VERSION = 2;

/** Upper bounds protect the client (and storage) from absurd or malicious documents. */
export const MAX_ITEMS = 20_000;
/** IDs are short tokens (UUIDs are 36 chars); anything longer is rejected. */
const MAX_ID_LENGTH = 64;

/** Persistable form of a `Plan`: plain JSON, no class instances, no `undefined`. */
export interface StoredPlan {
  schema: typeof PLAN_SCHEMA_VERSION;
  started: boolean;
  x: number;
  y: number;
  dir: Direction;
  segments: Segment[];
  openings: Opening[];
  annotations: Annotation[];
  log: LogEntry[];
}

/** Lightweight summary shown in lists, so the full drawing is only fetched when opened. */
export interface PlanStats {
  wallCount: number;
  openingCount: number;
  /** Total wall length in cm (2 decimals). */
  wallLengthCm: number;
  textCount: number;
  noteCount: number;
}

export class InvalidPlanDataError extends Error {
  constructor(reason: string) {
    super(`Invalid plan data: ${reason}`);
    this.name = 'InvalidPlanDataError';
  }
}

/** True when there is something worth saving (walls, openings, texts or notes). */
export function hasContent(plan: Pick<Plan, 'segments' | 'openings' | 'annotations'>): boolean {
  return plan.segments.length > 0 || plan.openings.length > 0 || plan.annotations.length > 0;
}

export function planStats(plan: Pick<Plan, 'segments' | 'openings' | 'annotations'>): PlanStats {
  const length = plan.segments.reduce((sum, s) => sum + Math.hypot(s.x2 - s.x1, s.y2 - s.y1), 0);
  return {
    wallCount: plan.segments.length,
    openingCount: plan.openings.length,
    wallLengthCm: Math.round(length * 100) / 100,
    textCount: plan.annotations.filter((a) => a.kind === 'text').length,
    noteCount: plan.annotations.filter((a) => a.kind === 'note').length,
  };
}

/** Copies only known fields, so stray runtime properties never leak into storage. */
export function serializePlan(plan: Plan): StoredPlan {
  return {
    schema: PLAN_SCHEMA_VERSION,
    started: plan.started,
    x: plan.x,
    y: plan.y,
    dir: plan.dir,
    segments: plan.segments.map((s) => ({ x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 })),
    openings: plan.openings.map((o) => ({
      id: o.id,
      type: o.type,
      width: o.width,
      height: o.height,
      sillHeight: o.sillHeight,
      hinge: o.hinge,
      swing: o.swing,
      x1: o.x1,
      y1: o.y1,
      x2: o.x2,
      y2: o.y2,
    })),
    annotations: plan.annotations.map((a) =>
      a.kind === 'note'
        ? { id: a.id, kind: 'note', x: a.x, y: a.y, text: a.text, createdAt: a.createdAt }
        : { id: a.id, kind: 'text', x: a.x, y: a.y, text: a.text },
    ),
    log: plan.log.map((e) => ({ ...e })),
  };
}

// ---------------------------------------------------------------- validation helpers

type DataRecord = Record<string, unknown>;

const isRecord = (v: unknown): v is DataRecord =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function num(record: DataRecord, key: string): number {
  const v = record[key];
  if (!isFiniteNumber(v)) throw new InvalidPlanDataError(`"${key}" must be a finite number`);
  return v;
}

function idOf(v: unknown): string {
  if (typeof v === 'string' && v.length > 0 && v.length <= MAX_ID_LENGTH) return v;
  throw new InvalidPlanDataError('invalid id');
}

function dirOf(v: unknown): Direction {
  if (typeof v === 'string' && (DIRECTIONS as readonly string[]).includes(v)) return v as Direction;
  throw new InvalidPlanDataError('invalid direction');
}

function openingTypeOf(v: unknown): OpeningType {
  if (v === 'door' || v === 'window') return v;
  throw new InvalidPlanDataError('invalid opening type');
}

function hingeOf(v: unknown): DoorHinge {
  if (v === 'start' || v === 'end') return v;
  throw new InvalidPlanDataError('invalid door hinge');
}

function swingOf(v: unknown): DoorSwing {
  if (v === 'left' || v === 'right') return v;
  throw new InvalidPlanDataError('invalid door swing');
}

function listOf(record: DataRecord, key: string): unknown[] {
  const v = record[key];
  if (!Array.isArray(v)) throw new InvalidPlanDataError(`"${key}" must be a list`);
  if (v.length > MAX_ITEMS) throw new InvalidPlanDataError(`"${key}" has too many items`);
  return v;
}

/** Throws when two items share an id (ids must be unique to edit items reliably). */
function assertUniqueIds(items: readonly { id: string }[], what: string): void {
  if (new Set(items.map((i) => i.id)).size !== items.length) {
    throw new InvalidPlanDataError(`duplicate ${what} id`);
  }
}

// ---------------------------------------------------------------- item parsers (v2)

function segmentOf(v: unknown): Segment {
  if (!isRecord(v)) throw new InvalidPlanDataError('segment must be an object');
  return { x1: num(v, 'x1'), y1: num(v, 'y1'), x2: num(v, 'x2'), y2: num(v, 'y2') };
}

function openingOf(v: unknown): Opening {
  if (!isRecord(v)) throw new InvalidPlanDataError('opening must be an object');
  const type = openingTypeOf(v['type']);
  const width = num(v, 'width');
  const height = v['height'] ?? null;
  const sillHeight = type === 'window' ? (v['sillHeight'] ?? null) : null;
  if (!isValidLength(width)) throw new InvalidPlanDataError('opening width must be positive');
  if (!isValidHeight(height)) {
    throw new InvalidPlanDataError(`opening height must be null or 0–${MAX_HEIGHT_CM}`);
  }
  if (!isValidSill(sillHeight)) throw new InvalidPlanDataError('invalid sill height');
  return {
    ...segmentOf(v),
    id: idOf(v['id']),
    type,
    width,
    height,
    sillHeight,
    hinge: hingeOf(v['hinge']),
    swing: swingOf(v['swing']),
  };
}

function annotationOf(v: unknown): Annotation {
  if (!isRecord(v)) throw new InvalidPlanDataError('annotation must be an object');
  const kind = v['kind'];
  if (kind !== 'text' && kind !== 'note') throw new InvalidPlanDataError('invalid annotation kind');
  const text = v['text'];
  if (!isValidAnnotationText(kind, text)) throw new InvalidPlanDataError('invalid annotation text');
  const base = { id: idOf(v['id']), x: num(v, 'x'), y: num(v, 'y'), text };
  return kind === 'note'
    ? { ...base, kind, createdAt: num(v, 'createdAt') }
    : { ...base, kind };
}

function logEntryOf(v: unknown): LogEntry {
  if (!isRecord(v)) throw new InvalidPlanDataError('log entry must be an object');
  switch (v['kind']) {
    case 'start':
      return { kind: 'start', x: num(v, 'x'), y: num(v, 'y') };
    case 'move':
      return { kind: 'move', dir: dirOf(v['dir']), length: num(v, 'length') };
    case 'opening':
      return { kind: 'opening', type: openingTypeOf(v['type']), width: num(v, 'width') };
    case 'jump':
      return { kind: 'jump', x: num(v, 'x'), y: num(v, 'y') };
    case 'edit-opening':
      return { kind: 'edit-opening', type: openingTypeOf(v['type']) };
    case 'annotation': {
      const annotation = v['annotation'];
      const action = v['action'];
      if (
        (annotation === 'text' || annotation === 'note') &&
        (action === 'add' || action === 'edit' || action === 'move' || action === 'remove')
      ) {
        return { kind: 'annotation', annotation, action };
      }
      throw new InvalidPlanDataError('invalid annotation log entry');
    }
    default:
      throw new InvalidPlanDataError('unknown log entry');
  }
}

// ---------------------------------------------------------------- migrations

/**
 * v1 → v2. Pure function over untrusted JSON: it only reshapes; full validation happens after.
 *  - Openings get deterministic ids (`o-1`, `o-2`, …) and the defaults that reproduce exactly how
 *    v1 drew them (hinge at start, swing to the left, no heights).
 *  - `annotations` starts empty.
 *  - The v1 `start` log entry had no coordinates; v1 always started at the origin.
 */
function migrateV1toV2(data: DataRecord): DataRecord {
  const openings = Array.isArray(data['openings']) ? data['openings'] : [];
  const log = Array.isArray(data['log']) ? data['log'] : [];
  return {
    ...data,
    schema: 2,
    openings: openings.map((o, i) =>
      isRecord(o)
        ? { ...o, id: `o-${i + 1}`, height: null, sillHeight: null, hinge: 'start', swing: 'left' }
        : o,
    ),
    annotations: [],
    log: log.map((e) => (isRecord(e) && e['kind'] === 'start' ? { kind: 'start', x: 0, y: 0 } : e)),
  };
}

/** Ordered list of upgrade steps: index = source version. */
const MIGRATIONS: Record<number, (data: DataRecord) => DataRecord> = {
  1: migrateV1toV2,
};

/** Upgrades any supported older document to the current schema shape. */
function migrate(data: DataRecord): DataRecord {
  let current = data;
  let version = current['schema'];
  while (typeof version === 'number' && version < PLAN_SCHEMA_VERSION) {
    const step = MIGRATIONS[version];
    if (!step) break;
    current = step(current);
    version = current['schema'];
  }
  return current;
}

/**
 * Validates untrusted data (from storage/network/files), migrates old versions, and rebuilds a
 * `Plan`. Throws `InvalidPlanDataError`; never returns partially valid data.
 */
export function deserializePlan(input: unknown): Plan {
  if (!isRecord(input)) throw new InvalidPlanDataError('not an object');
  const data = migrate(input);
  if (data['schema'] !== PLAN_SCHEMA_VERSION) {
    throw new InvalidPlanDataError(`unsupported schema ${String(input['schema'])}`);
  }
  if (typeof data['started'] !== 'boolean') throw new InvalidPlanDataError('"started" must be boolean');

  const openings = listOf(data, 'openings').map(openingOf);
  const annotations = listOf(data, 'annotations').map(annotationOf);
  assertUniqueIds(openings, 'opening');
  assertUniqueIds(annotations, 'annotation');

  return {
    started: data['started'],
    x: snap(num(data, 'x')),
    y: snap(num(data, 'y')),
    dir: dirOf(data['dir']),
    segments: listOf(data, 'segments').map(segmentOf),
    openings,
    annotations,
    log: listOf(data, 'log').map(logEntryOf),
  };
}
