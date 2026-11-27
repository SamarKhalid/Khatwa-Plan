import { derived, get, writable, type Readable } from 'svelte/store';
import {
  canRedo,
  canUndo,
  commit,
  createHistory,
  redo as redoHistory,
  undo as undoHistory,
  type History,
} from '@/core/history';
import {
  addAnnotation,
  addOpening,
  createPlan,
  jumpTo,
  move,
  nextDoorOrientation,
  removeAnnotation,
  startPlan,
  updateAnnotation,
  updateOpening,
  type AnnotationKind,
  type AnnotationPatch,
  type Direction,
  type NewOpening,
  type OpeningPatch,
  type Plan,
  type Point,
} from '@/core/plan';
import { createId } from '@/platform/id';

/**
 * Editor store — the single place where UI intents become plan changes.
 *
 * Responsibilities:
 *  - wraps every plan transformation in the undo/redo history (one user action = one undo step);
 *  - injects side effects the pure core must not own: unique IDs and timestamps;
 *  - tracks which saved document (id + name) is open.
 */

export interface EditorView {
  plan: Plan;
  planId: string | null;
  planName: string | null;
  canUndo: boolean;
  canRedo: boolean;
}

/** Opening input from the UI: the editor generates the id. */
export type OpeningInput = Omit<NewOpening, 'id'>;

/** Annotation input from the UI: the editor generates id (and createdAt for notes). */
export interface AnnotationInput {
  kind: AnnotationKind;
  x: number;
  y: number;
  text: string;
}

export interface Editor extends Readable<EditorView> {
  /** Starts a brand-new drawing (at `at`, default origin) and clears undo history and identity. */
  start(at?: Point): void;
  /** Loads an existing plan (e.g. from saved history) with its ID and title. */
  load(plan: Plan, name?: string | null, id?: string | null): void;
  /** Sets or renames the current plan title. */
  setName(name: string | null): void;
  /** Sets the saved plan document ID. */
  setPlanId(id: string | null): void;

  // Each command returns false when it was a no-op (not started / invalid input / no change).
  move(dir: Direction, length: number): boolean;
  /** Moves the pen without drawing (starts the sheet there if needed). */
  jumpTo(x: number, y: number): boolean;
  /** Returns the new opening id, or null when rejected. */
  addOpening(input: OpeningInput): string | null;
  updateOpening(id: string, patch: OpeningPatch): boolean;
  /** Cycles the 4 mirror orientations on the most recently added door (shortcut M). */
  cycleLastDoorMirror(): boolean;
  /** Returns the new annotation id, or null when rejected. */
  addAnnotation(input: AnnotationInput): string | null;
  updateAnnotation(id: string, patch: AnnotationPatch): boolean;
  removeAnnotation(id: string): boolean;
  undo(): boolean;
  redo(): boolean;
}

/** Injectable side effects (tests pass deterministic versions). */
export interface EditorDeps {
  createId: () => string;
  now: () => number;
}

const DEFAULT_DEPS: EditorDeps = { createId, now: () => Date.now() };

export function createEditor(
  initial: Plan = createPlan(),
  initialName: string | null = null,
  initialId: string | null = null,
  deps: EditorDeps = DEFAULT_DEPS,
): Editor {
  const store = writable<History<Plan>>(createHistory(initial));
  const planName = writable<string | null>(initialName);
  const planId = writable<string | null>(initialId);

  const view = derived(
    [store, planName, planId],
    ([h, name, id]): EditorView => ({
      plan: h.present,
      planName: name,
      planId: id,
      canUndo: canUndo(h),
      canRedo: canRedo(h),
    }),
  );

  /** Applies a plan transformation as one undoable step. */
  function apply(transform: (plan: Plan) => Plan): boolean {
    const before = get(store);
    const after = commit(before, transform(before.present));
    if (after === before) return false;
    store.set(after);
    return true;
  }

  function step(transition: (h: History<Plan>) => History<Plan>): boolean {
    const before = get(store);
    const after = transition(before);
    if (after === before) return false;
    store.set(after);
    return true;
  }

  return {
    subscribe: view.subscribe,
    start: (at?: Point) => {
      store.set(createHistory(startPlan(at)));
      planName.set(null);
      planId.set(null);
    },
    load: (plan: Plan, name: string | null = null, id: string | null = null) => {
      store.set(createHistory(plan));
      planName.set(name);
      planId.set(id);
    },
    setName: (name: string | null) => planName.set(name),
    setPlanId: (id: string | null) => planId.set(id),

    move: (dir, length) => apply((p) => move(p, dir, length)),
    jumpTo: (x, y) => apply((p) => jumpTo(p, x, y)),

    addOpening: (input) => {
      const id = deps.createId();
      return apply((p) => addOpening(p, { ...input, id })) ? id : null;
    },
    updateOpening: (id, patch) => apply((p) => updateOpening(p, id, patch)),
    cycleLastDoorMirror: () =>
      apply((p) => {
        const lastDoor = [...p.openings].reverse().find((o) => o.type === 'door');
        if (!lastDoor) return p;
        return updateOpening(p, lastDoor.id, nextDoorOrientation(lastDoor.hinge, lastDoor.swing));
      }),

    addAnnotation: (input) => {
      const id = deps.createId();
      const annotation =
        input.kind === 'note'
          ? { id, kind: 'note' as const, x: input.x, y: input.y, text: input.text, createdAt: deps.now() }
          : { id, kind: 'text' as const, x: input.x, y: input.y, text: input.text };
      return apply((p) => addAnnotation(p, annotation)) ? id : null;
    },
    updateAnnotation: (id, patch) => apply((p) => updateAnnotation(p, id, patch)),
    removeAnnotation: (id) => apply((p) => removeAnnotation(p, id)),

    undo: () => step(undoHistory),
    redo: () => step(redoHistory),
  };
}
