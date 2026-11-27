/**
 * Plan domain model — the heart of the app.
 *
 * Rules every function in this file follows:
 *  - PURE & IMMUTABLE: every operation returns a NEW `Plan`; inputs are never mutated.
 *  - NO-OP DETECTION: invalid input returns the SAME plan instance, so callers (the editor /
 *    undo history) can detect "nothing happened" with `next === plan`.
 *  - NO SIDE EFFECTS: IDs and timestamps are passed in by the caller (see `src/app/editor.ts`),
 *    which keeps this module deterministic and trivially testable.
 *
 * Units are centimetres. Coordinates: origin (0,0), +X right, +Y up (CAD convention).
 */

// ------------------------------------------------------------------ basic types

export type Direction = 'up' | 'down' | 'left' | 'right';
export type OpeningType = 'door' | 'window';

/**
 * Door mirroring = hinge side × swing side, which gives the 4 possible door orientations.
 * Both are RELATIVE to the drawing direction of the opening (from its start point to its end point):
 *  - `hinge`: which end of the opening the leaf is attached to.
 *  - `swing`: which side of the wall the leaf opens into (left/right as seen walking along the wall).
 */
export type DoorHinge = 'start' | 'end';
export type DoorSwing = 'left' | 'right';

export interface DoorOrientation {
  readonly hinge: DoorHinge;
  readonly swing: DoorSwing;
}

/** Canonical 4 door mirror combinations: hinge side × swing side. */
export const DOOR_ORIENTATIONS: readonly DoorOrientation[] = [
  { hinge: 'start', swing: 'left' },
  { hinge: 'start', swing: 'right' },
  { hinge: 'end', swing: 'left' },
  { hinge: 'end', swing: 'right' },
];

/** Advances to the next of the 4 mirror orientations (used by the M shortcut). */
export function nextDoorOrientation(hinge: DoorHinge, swing: DoorSwing): DoorOrientation {
  const index = DOOR_ORIENTATIONS.findIndex((o) => o.hinge === hinge && o.swing === swing);
  return DOOR_ORIENTATIONS[(index + 1) % DOOR_ORIENTATIONS.length]!;
}

export interface Point {
  x: number;
  y: number;
}

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** A door or window placed along the drawing path. */
export interface Opening extends Segment {
  /** Stable identifier, used to select and edit the opening later. */
  id: string;
  type: OpeningType;
  /** Length along the wall (cm). */
  width: number;
  /** Optional opening height (cm). `null` = not specified. */
  height: number | null;
  /** Optional window sill height above the floor (cm). Always `null` for doors. */
  sillHeight: number | null;
  /** Door orientation (ignored when drawing windows, kept for a uniform shape). */
  hinge: DoorHinge;
  swing: DoorSwing;
}

/** Free text label placed anywhere on the sheet (e.g. "Kitchen"). */
export interface TextAnnotation {
  id: string;
  kind: 'text';
  x: number;
  y: number;
  text: string;
}

/** Long-form note shown as a pin; opens on tap. */
export interface NoteAnnotation {
  id: string;
  kind: 'note';
  x: number;
  y: number;
  text: string;
  /** Epoch milliseconds when the note was created. */
  createdAt: number;
}

export type Annotation = TextAnnotation | NoteAnnotation;
export type AnnotationKind = Annotation['kind'];

/** Structured (not pre-translated) so the UI can render the history in any language. */
export type LogEntry =
  | { kind: 'start'; x: number; y: number }
  | { kind: 'move'; dir: Direction; length: number }
  | { kind: 'opening'; type: OpeningType; width: number }
  | { kind: 'jump'; x: number; y: number }
  | { kind: 'edit-opening'; type: OpeningType }
  | { kind: 'annotation'; annotation: AnnotationKind; action: 'add' | 'edit' | 'move' | 'remove' };

export interface Plan {
  started: boolean;
  /** Current pen position. */
  x: number;
  y: number;
  /** Last movement direction (openings extend along it). */
  dir: Direction;
  segments: readonly Segment[];
  openings: readonly Opening[];
  annotations: readonly Annotation[];
  log: readonly LogEntry[];
}

// ------------------------------------------------------------------ limits

/** Maximum characters for a short text label. */
export const MAX_TEXT_LENGTH = 120;
/** Maximum characters for a note body. */
export const MAX_NOTE_LENGTH = 2000;
/** Upper bound for heights (cm) — 100 m is far beyond any real opening. */
export const MAX_HEIGHT_CM = 10_000;

// ------------------------------------------------------------------ helpers

export const DIRECTIONS: readonly Direction[] = ['up', 'down', 'left', 'right'];

const VECTORS: Record<Direction, readonly [number, number]> = {
  up: [0, 1],
  down: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

export function vectorOf(dir: Direction): readonly [number, number] {
  return VECTORS[dir];
}

/** Removes floating-point noise (0.1 + 0.2) without losing real precision. */
export function snap(n: number): number {
  return Math.round(n * 1e6) / 1e6;
}

/** A strictly positive, finite number (wall lengths, widths, heights). */
export function isValidLength(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** Optional opening height: `null`, or a positive length up to `MAX_HEIGHT_CM`. */
export function isValidHeight(value: unknown): value is number | null {
  return value === null || (isValidLength(value) && value <= MAX_HEIGHT_CM);
}

/** Optional sill height: `null`, or 0…`MAX_HEIGHT_CM` (0 = window starts at floor level). */
export function isValidSill(value: unknown): value is number | null {
  return (
    value === null ||
    (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= MAX_HEIGHT_CM)
  );
}

/**
 * Parses an optional form field whose bound value may be a `number` (Svelte `<input type="number">`),
 * `string`, `null`, or `undefined`. Returns `null` when blank, a finite number, or `'invalid'`.
 */
export function parseOptionalNumber(raw: unknown): number | null | 'invalid' {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 'invalid';
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed === '') return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : 'invalid';
  }
  return 'invalid';
}

/** Max characters allowed for an annotation kind. */
export function maxTextLength(kind: AnnotationKind): number {
  return kind === 'note' ? MAX_NOTE_LENGTH : MAX_TEXT_LENGTH;
}

/** Non-empty after trimming and within the length limit for its kind. */
export function isValidAnnotationText(kind: AnnotationKind, text: unknown): text is string {
  return typeof text === 'string' && text.trim().length > 0 && text.length <= maxTextLength(kind);
}

const isFinitePoint = (x: number, y: number): boolean => Number.isFinite(x) && Number.isFinite(y);

// ------------------------------------------------------------------ lifecycle

/** An empty, not-yet-started sheet. */
export function createPlan(): Plan {
  return {
    started: false,
    x: 0,
    y: 0,
    dir: 'right',
    segments: [],
    openings: [],
    annotations: [],
    log: [],
  };
}

/** A fresh drawing with the pen at `at` (default: the origin). */
export function startPlan(at: Point = { x: 0, y: 0 }): Plan {
  const x = snap(at.x);
  const y = snap(at.y);
  return { ...createPlan(), started: true, x, y, log: [{ kind: 'start', x, y }] };
}

// ------------------------------------------------------------------ drawing

/** Draws a wall from the pen in `dir`. */
export function move(plan: Plan, dir: Direction, length: number): Plan {
  if (!plan.started || !isValidLength(length)) return plan;
  const [dx, dy] = VECTORS[dir];
  const x2 = snap(plan.x + dx * length);
  const y2 = snap(plan.y + dy * length);
  return {
    ...plan,
    x: x2,
    y: y2,
    dir,
    segments: [...plan.segments, { x1: plan.x, y1: plan.y, x2, y2 }],
    log: [...plan.log, { kind: 'move', dir, length }],
  };
}

/**
 * Moves the pen to any point WITHOUT drawing a wall ("adjust point").
 * On a sheet that was not started yet, this starts it at that point while KEEPING any
 * annotations already placed. The current direction is kept so a following door/window still
 * has a sensible orientation.
 */
export function jumpTo(plan: Plan, x: number, y: number): Plan {
  if (!isFinitePoint(x, y)) return plan;
  const nx = snap(x);
  const ny = snap(y);
  if (!plan.started) {
    return { ...startPlan({ x: nx, y: ny }), annotations: plan.annotations };
  }
  if (nx === plan.x && ny === plan.y) return plan;
  return { ...plan, x: nx, y: ny, log: [...plan.log, { kind: 'jump', x: nx, y: ny }] };
}

// ------------------------------------------------------------------ openings

/** Everything needed to create an opening; optional fields fall back to sensible defaults. */
export interface NewOpening {
  id: string;
  type: OpeningType;
  width: number;
  height?: number | null;
  sillHeight?: number | null;
  hinge?: DoorHinge;
  swing?: DoorSwing;
}

/** Fields of an existing opening the user may change later (geometry stays fixed). */
export type OpeningPatch = Partial<Pick<Opening, 'height' | 'sillHeight' | 'hinge' | 'swing'>>;

/** Adds a door/window along the current direction; the pen continues from its end. */
export function addOpening(plan: Plan, input: NewOpening): Plan {
  const height = input.height ?? null;
  // Sill height only makes sense for windows.
  const sillHeight = input.type === 'window' ? (input.sillHeight ?? null) : null;
  if (
    !plan.started ||
    !input.id ||
    !isValidLength(input.width) ||
    !isValidHeight(height) ||
    !isValidSill(sillHeight) ||
    plan.openings.some((o) => o.id === input.id)
  ) {
    return plan;
  }
  const [dx, dy] = VECTORS[plan.dir];
  const x2 = snap(plan.x + dx * input.width);
  const y2 = snap(plan.y + dy * input.width);
  const opening: Opening = {
    id: input.id,
    type: input.type,
    width: input.width,
    height,
    sillHeight,
    hinge: input.hinge ?? 'start',
    swing: input.swing ?? 'left',
    x1: plan.x,
    y1: plan.y,
    x2,
    y2,
  };
  return {
    ...plan,
    x: x2,
    y: y2,
    openings: [...plan.openings, opening],
    log: [...plan.log, { kind: 'opening', type: input.type, width: input.width }],
  };
}

/** Updates height / sill / mirror of an existing opening. No-op when nothing really changes. */
export function updateOpening(plan: Plan, id: string, patch: OpeningPatch): Plan {
  const index = plan.openings.findIndex((o) => o.id === id);
  const current = plan.openings[index];
  if (!current) return plan;

  const next: Opening = { ...current, ...patch };
  if (next.type === 'door') next.sillHeight = null;
  if (!isValidHeight(next.height) || !isValidSill(next.sillHeight)) return plan;

  const unchanged =
    next.height === current.height &&
    next.sillHeight === current.sillHeight &&
    next.hinge === current.hinge &&
    next.swing === current.swing;
  if (unchanged) return plan;

  const openings = plan.openings.slice();
  openings[index] = next;
  return { ...plan, openings, log: [...plan.log, { kind: 'edit-opening', type: next.type }] };
}

// ------------------------------------------------------------------ annotations

/** Fields of an existing annotation the user may change. */
export type AnnotationPatch = Partial<Pick<Annotation, 'text' | 'x' | 'y'>>;

/**
 * Places a text label or note. Annotations do NOT require a started drawing: users may jot
 * notes on an empty sheet first.
 */
export function addAnnotation(plan: Plan, annotation: Annotation): Plan {
  if (
    !annotation.id ||
    !isFinitePoint(annotation.x, annotation.y) ||
    !isValidAnnotationText(annotation.kind, annotation.text) ||
    plan.annotations.some((a) => a.id === annotation.id)
  ) {
    return plan;
  }
  const clean: Annotation = {
    ...annotation,
    x: snap(annotation.x),
    y: snap(annotation.y),
    text: annotation.text.trim(),
  };
  return {
    ...plan,
    annotations: [...plan.annotations, clean],
    log: [...plan.log, { kind: 'annotation', annotation: clean.kind, action: 'add' }],
  };
}

/** Edits the text and/or position of an annotation. */
export function updateAnnotation(plan: Plan, id: string, patch: AnnotationPatch): Plan {
  const index = plan.annotations.findIndex((a) => a.id === id);
  const current = plan.annotations[index];
  if (!current) return plan;

  const next: Annotation = {
    ...current,
    text: patch.text !== undefined ? patch.text.trim() : current.text,
    x: patch.x !== undefined ? snap(patch.x) : current.x,
    y: patch.y !== undefined ? snap(patch.y) : current.y,
  };
  if (!isValidAnnotationText(next.kind, next.text) || !isFinitePoint(next.x, next.y)) return plan;
  if (next.text === current.text && next.x === current.x && next.y === current.y) return plan;

  const action = next.text === current.text ? 'move' : 'edit';
  const annotations = plan.annotations.slice();
  annotations[index] = next;
  return {
    ...plan,
    annotations,
    log: [...plan.log, { kind: 'annotation', annotation: next.kind, action }],
  };
}

/** Deletes an annotation by id. */
export function removeAnnotation(plan: Plan, id: string): Plan {
  const target = plan.annotations.find((a) => a.id === id);
  if (!target) return plan;
  return {
    ...plan,
    annotations: plan.annotations.filter((a) => a.id !== id),
    log: [...plan.log, { kind: 'annotation', annotation: target.kind, action: 'remove' }],
  };
}

// ------------------------------------------------------------------ formatting

/** Number formatting for display and export: at most 2 decimals, no trailing zeros. */
export function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}
