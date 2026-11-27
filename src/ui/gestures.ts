/**
 * Gesture recognizer for the drawing canvas — framework-free and DOM-free so it is unit-testable.
 *
 * It turns raw pointer events into intent:
 *  - TAP        : quick press & release without moving   → select / place things
 *  - LONG PRESS : press & hold without moving            → add a note anywhere
 *  - DRAG       : press on a draggable item + move >slop → reposition text/notes smoothly
 *  - PAN        : press elsewhere + move > slop          → move the sheet
 *  - PINCH      : two pointers                           → zoom around their midpoint
 *
 * Flow:
 *   idle ─down→ pending ─move>slop (item claimed)─▶ dragging ─up→ dragEnd
 *                      ─move>slop (not claimed)──▶ panning
 *                      ─2nd pointer──────────────▶ pinching
 *                      ─held─────────────────────▶ long-press fired (release is swallowed)
 *                      ─up───────────────────────▶ tap
 */

export interface GestureHandlers {
  onTap(x: number, y: number): void;
  onLongPress(x: number, y: number): void;
  onPan(dx: number, dy: number): void;
  /** `factor` > 1 zooms in; (cx, cy) is the pinch midpoint. */
  onPinch(cx: number, cy: number, factor: number): void;
  /**
   * Optional drag hook: called with the touch-down origin `(x, y)` once movement passes `slop`.
   * Return `true` to handle the gesture as an item drag instead of panning the canvas.
   */
  onDragStart?(x: number, y: number): boolean;
  onDragMove?(x: number, y: number): void;
  onDragEnd?(x: number, y: number): void;
  onDragCancel?(): void;
}

/** Timer functions are injectable so tests can drive time manually. */
export interface GestureTimers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface GestureOptions {
  /** Movement (px) tolerated before a press becomes a pan/drag. Fingers are never perfectly still. */
  slopPx?: number;
  /** Hold duration (ms) for a long press. 500 ms matches Android & iOS conventions. */
  longPressMs?: number;
  timers?: GestureTimers;
}

type Mode = 'idle' | 'pending' | 'dragging' | 'panning' | 'pinching' | 'consumed';

interface Pt {
  x: number;
  y: number;
}

const DEFAULT_TIMERS: GestureTimers = {
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: (h) => globalThis.clearTimeout(h as ReturnType<typeof setTimeout>),
};

export class GestureRecognizer {
  private readonly pointers = new Map<number, Pt>();
  private mode: Mode = 'idle';
  /** Where the current press started (for slop, tap & drag hit-testing). */
  private origin: Pt = { x: 0, y: 0 };
  private pinchDistance = 0;
  private timer: unknown = null;

  private readonly slop: number;
  private readonly longPressMs: number;
  private readonly timers: GestureTimers;

  constructor(
    private readonly handlers: GestureHandlers,
    options: GestureOptions = {},
  ) {
    this.slop = options.slopPx ?? 8;
    this.longPressMs = options.longPressMs ?? 500;
    this.timers = options.timers ?? DEFAULT_TIMERS;
  }

  /** A pointer touched down at (x, y) — coordinates are relative to the canvas. */
  down(id: number, x: number, y: number): void {
    this.pointers.set(id, { x, y });

    if (this.pointers.size === 1) {
      this.mode = 'pending';
      this.origin = { x, y };
      this.startLongPressTimer();
    } else if (this.pointers.size === 2) {
      // A second finger always means zoom: cancel any pending tap/long-press or active item drag.
      this.clearTimer();
      if (this.mode === 'dragging') this.handlers.onDragCancel?.();
      this.mode = 'pinching';
      this.pinchDistance = this.currentDistance();
    }
  }

  move(id: number, x: number, y: number): void {
    const prev = this.pointers.get(id);
    if (!prev) return;
    const next = { x, y };
    this.pointers.set(id, next);

    switch (this.mode) {
      case 'pending':
        if (Math.hypot(x - this.origin.x, y - this.origin.y) > this.slop) {
          this.clearTimer();
          if (this.handlers.onDragStart?.(this.origin.x, this.origin.y)) {
            this.mode = 'dragging';
            this.handlers.onDragMove?.(x, y);
          } else {
            this.mode = 'panning';
            // Apply the whole movement since touch-down so the sheet doesn't "jump".
            this.handlers.onPan(x - this.origin.x, y - this.origin.y);
          }
        }
        break;
      case 'dragging':
        this.handlers.onDragMove?.(x, y);
        break;
      case 'panning':
        this.handlers.onPan(x - prev.x, y - prev.y);
        break;
      case 'pinching': {
        const d = this.currentDistance();
        const [a, b] = [...this.pointers.values()];
        if (a && b && this.pinchDistance > 0 && d > 0) {
          this.handlers.onPinch((a.x + b.x) / 2, (a.y + b.y) / 2, d / this.pinchDistance);
          this.pinchDistance = d;
        }
        break;
      }
      default:
        break;
    }
  }

  up(id: number): void {
    const last = this.pointers.get(id);
    if (!last) return;
    this.pointers.delete(id);

    if (this.mode === 'pending' && this.pointers.size === 0) {
      this.clearTimer();
      this.handlers.onTap(this.origin.x, this.origin.y);
    } else if (this.mode === 'dragging' && this.pointers.size === 0) {
      this.handlers.onDragEnd?.(last.x, last.y);
    }
    this.afterRelease();
  }

  /** The OS cancelled the pointer (e.g. a system gesture) — never treat as tap or committed drag. */
  cancel(id: number): void {
    if (!this.pointers.delete(id)) return;
    this.clearTimer();
    if (this.mode === 'dragging') this.handlers.onDragCancel?.();
    if (this.mode === 'pending') this.mode = 'consumed';
    this.afterRelease();
  }

  /** Clears all state (e.g. when the canvas unmounts). */
  reset(): void {
    this.clearTimer();
    if (this.mode === 'dragging') this.handlers.onDragCancel?.();
    this.pointers.clear();
    this.mode = 'idle';
  }

  // ---------------------------------------------------------------- internals

  private afterRelease(): void {
    if (this.pointers.size === 0) {
      this.mode = 'idle';
    } else if (this.pointers.size === 1 && this.mode === 'pinching') {
      // Lifting one finger of a pinch continues as a pan with the remaining finger.
      this.mode = 'panning';
    } else if (this.pointers.size === 2) {
      this.pinchDistance = this.currentDistance();
    }
  }

  private startLongPressTimer(): void {
    this.clearTimer();
    this.timer = this.timers.setTimeout(() => {
      this.timer = null;
      if (this.mode !== 'pending') return;
      this.mode = 'consumed'; // the following release must not also produce a tap
      this.handlers.onLongPress(this.origin.x, this.origin.y);
    }, this.longPressMs);
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      this.timers.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private currentDistance(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
}
