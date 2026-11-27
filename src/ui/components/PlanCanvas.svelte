<script lang="ts" module>
  import type { TextExtent } from '@/core/hit-test';
  import type { Point } from '@/core/plan';

  /**
   * What the canvas reports for a tap / long press. The canvas is only an input/output device:
   * it converts screen pixels into world centimetres and hands the editor everything it needs
   * to decide what the gesture means (hit-testing, snapping…).
   */
  export interface CanvasPointerInfo {
    /** Gesture position in world coordinates (cm). */
    world: Point;
    /** A comfortable finger-sized tolerance (≈ 22 px) converted to cm at the current zoom. */
    toleranceCm: number;
    /** Measures a text label in cm with the real canvas font (for accurate hit-testing). */
    measureText: (text: string) => TextExtent;
  }
</script>

<script lang="ts">
  import type { ToolMode } from '@/app/tool-mode';
  import { hitTest, roundToCm } from '@/core/hit-test';
  import type { Plan } from '@/core/plan';
  import type { Snippet } from 'svelte';
  import { t } from '@/i18n';
  import { hapticTap } from '@/platform/haptics';
  import {
    LABEL_HALF_HEIGHT_PX,
    NOTE_PIN_RADIUS_PX,
    measureLabelPx,
    renderPlan,
  } from '@/render/renderer';
  import {
    DEFAULT_SCALE,
    centered,
    centeredOn,
    gridStepCm,
    pan,
    pxToCm,
    toWorld,
    zoomAt,
    type Viewport,
  } from '@/render/viewport';
  import { GestureRecognizer } from '@/ui/gestures';
  import { toast } from '@/ui/toast';

  let {
    plan,
    mode = 'navigate',
    selectedId = null,
    ontap,
    onlongpress,
    onmoveannotation,
    children,
  }: {
    plan: Plan;
    mode?: ToolMode;
    selectedId?: string | null;
    ontap?: (info: CanvasPointerInfo) => void;
    onlongpress?: (info: CanvasPointerInfo) => void;
    /** Called once when the user finishes dragging a text label or note pin to a new position. */
    onmoveannotation?: (id: string, x: number, y: number) => void;
    /** Overlays rendered on top of the canvas (e.g. the placement-mode banner). */
    children?: Snippet;
  } = $props();

  /** Finger-friendly hit radius in px (Material/Apple guidelines recommend ≥ 44 px targets). */
  const TOUCH_TOLERANCE_PX = 22;

  let canvas: HTMLCanvasElement;
  let size = $state({ w: 0, h: 0 });
  let vp = $state<Viewport>({ ox: 0, oy: 0, scale: DEFAULT_SCALE });
  let sized = false;

  /** Live position while dragging a text label or note pin (committed on release). */
  let drag = $state<{ id: string; grabOffset: Point; x: number; y: number } | null>(null);
  let hoveringDraggable = $state(false);

  const gridCm = $derived(gridStepCm(vp.scale));

  // ------------------------------------------------------------ sizing & drawing

  // Resize: keep the backing store sharp on high-DPI screens.
  $effect(() => {
    const observer = new ResizeObserver(() => {
      const r = canvas.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(r.width * dpr));
      canvas.height = Math.max(1, Math.round(r.height * dpr));
      if (!sized && r.width > 0) {
        sized = true;
        vp = centered(r.width, r.height, vp.scale);
      }
      size = { w: r.width, h: r.height };
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  });

  // Redraw whenever the plan, viewport, size, mode, selection, drag, or language changes.
  $effect(() => {
    if (size.w === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderPlan(ctx, size.w, size.h, vp, {
      plan,
      labels: { door: $t('editor.door'), window: $t('editor.window'), sill: $t('editor.sill') },
      selectedId: drag?.id ?? selectedId,
      showSnapPoints: mode === 'place-pen',
      dragOverride: drag ? { id: drag.id, x: drag.x, y: drag.y } : null,
    });
  });

  // ------------------------------------------------------------ gesture → world info

  /** Builds the world-space info for a gesture at canvas-local (sx, sy). */
  function pointerInfo(sx: number, sy: number): CanvasPointerInfo {
    const ctx = canvas.getContext('2d');
    const current = vp;
    return {
      world: toWorld(current, sx, sy),
      // Pins are drawn bigger than the default tolerance; never make them harder to hit.
      toleranceCm: pxToCm(current, Math.max(TOUCH_TOLERANCE_PX, NOTE_PIN_RADIUS_PX + 6)),
      measureText: (text) => ({
        halfWidth: pxToCm(current, (ctx ? measureLabelPx(ctx, text) : text.length * 8) / 2),
        halfHeight: pxToCm(current, LABEL_HALF_HEIGHT_PX),
      }),
    };
  }

  function findDraggableAnnotation(sx: number, sy: number) {
    if (mode !== 'navigate') return null;
    const info = pointerInfo(sx, sy);
    const hit = hitTest(plan, info.world, {
      tolerance: info.toleranceCm,
      measureText: info.measureText,
    });
    if (hit?.kind !== 'annotation') return null;
    const ann = plan.annotations.find((a) => a.id === hit.id);
    return ann ? { ann, info } : null;
  }

  const gestures = new GestureRecognizer({
    onTap: (x, y) => ontap?.(pointerInfo(x, y)),
    onLongPress: (x, y) => onlongpress?.(pointerInfo(x, y)),
    onPan: (dx, dy) => (vp = pan(vp, dx, dy)),
    onPinch: (cx, cy, factor) => (vp = zoomAt(vp, cx, cy, factor)),
    onDragStart: (x, y) => {
      const found = findDraggableAnnotation(x, y);
      if (!found) return false;
      const { ann, info } = found;
      // Preserve grab offset so the label/pin never jumps its center under the finger.
      drag = {
        id: ann.id,
        grabOffset: { x: ann.x - info.world.x, y: ann.y - info.world.y },
        x: ann.x,
        y: ann.y,
      };
      hapticTap(10);
      return true;
    },
    onDragMove: (x, y) => {
      if (!drag) return;
      const world = toWorld(vp, x, y);
      drag = { ...drag, x: world.x + drag.grabOffset.x, y: world.y + drag.grabOffset.y };
    },
    onDragEnd: (x, y) => {
      if (!drag) return;
      const world = toWorld(vp, x, y);
      const finalPos = roundToCm({
        x: world.x + drag.grabOffset.x,
        y: world.y + drag.grabOffset.y,
      });
      const id = drag.id;
      drag = null;
      onmoveannotation?.(id, finalPos.x, finalPos.y);
    },
    onDragCancel: () => {
      drag = null;
    },
  });

  $effect(() => () => gestures.reset());

  /** Converts a pointer event to canvas-local CSS pixels. */
  function local(e: PointerEvent | MouseEvent): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  let lastPointerType = 'mouse';

  function onPointerDown(e: PointerEvent) {
    lastPointerType = e.pointerType;
    // Only the primary mouse button pans/taps/drags; right-click is handled by `oncontextmenu`.
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    const p = local(e);
    gestures.down(e.pointerId, p.x, p.y);
  }

  function onPointerMove(e: PointerEvent) {
    const p = local(e);
    gestures.move(e.pointerId, p.x, p.y);
    // Desktop cursor hint when hovering over a movable text label or note pin.
    if (e.pointerType === 'mouse' && e.buttons === 0 && !drag) {
      hoveringDraggable = Boolean(findDraggableAnnotation(p.x, p.y));
    }
  }

  function onPointerUp(e: PointerEvent) {
    gestures.up(e.pointerId);
  }

  function onPointerCancel(e: PointerEvent) {
    gestures.cancel(e.pointerId);
  }

  function onPointerLeave() {
    hoveringDraggable = false;
  }

  /**
   * Always suppress the browser menu on the canvas. On desktop a right-click acts as a long
   * press; on touch devices the recognizer's own timer already handled it.
   */
  function onContextMenu(e: MouseEvent) {
    e.preventDefault();
    if (lastPointerType === 'mouse') {
      const p = local(e);
      onlongpress?.(pointerInfo(p.x, p.y));
    }
  }

  // Wheel zoom needs a non-passive listener to call preventDefault.
  $effect(() => {
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = local(e);
      vp = zoomAt(vp, p.x, p.y, e.deltaY < 0 ? 1.12 : 1 / 1.12);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  });

  /** Re-centres the view on the origin, keeping the current zoom. */
  export function goHome(silent = false) {
    vp = centered(size.w, size.h, vp.scale);
    if (!silent) toast.show('editor.toast.homed');
  }

  /** Centres the view on a specific world point (used when jumping to a note). */
  export function panTo(worldX: number, worldY: number) {
    vp = centeredOn(size.w, size.h, worldX, worldY, vp.scale);
  }
</script>

<div class="drawing">
  <canvas
    bind:this={canvas}
    class:placing={mode !== 'navigate'}
    class:draggable={mode === 'navigate' && hoveringDraggable && !drag}
    class:dragging={Boolean(drag)}
    aria-label={$t('editor.canvas.label')}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerCancel}
    onpointerleave={onPointerLeave}
    oncontextmenu={onContextMenu}
  ></canvas>
  <button type="button" class="home" onclick={() => goHome()}>⌖ {$t('editor.home')}</button>
  <div class="scale">{$t('editor.grid', { n: gridCm })}</div>
  {@render children?.()}
</div>

<style>
  .drawing {
    position: relative;
    overflow: hidden;
    background: var(--paper);
    min-height: 0;
  }
  canvas {
    width: 100%;
    height: 100%;
    display: block;
    touch-action: none;
    cursor: grab;
    /* Long press must not trigger iOS text selection / callout menus. */
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
  }
  canvas:active,
  canvas.dragging {
    cursor: grabbing;
  }
  canvas.draggable {
    cursor: move;
  }
  canvas.placing {
    cursor: crosshair;
  }
  .home {
    position: absolute;
    inset-block-start: 12px;
    inset-inline-start: 14px;
    background: #ffffffe6;
    color: var(--green);
    border: 1px solid var(--line);
    padding: 8px 12px;
    border-radius: 10px;
    font-size: 13px;
    font-weight: 700;
    box-shadow: 0 2px 8px #15251d1a;
  }
  .home:active {
    transform: scale(0.97);
  }
  .scale {
    position: absolute;
    inset-block-end: 12px;
    inset-inline-end: 14px;
    color: var(--muted);
    font-size: 12px;
    background: #ffffffd9;
    padding: 6px 9px;
    border-radius: 8px;
    pointer-events: none;
  }
  @media (max-width: 640px) {
    .home {
      font-size: 11px;
      padding: 6px 9px;
      inset-block-start: 8px;
      inset-inline-start: 8px;
      min-height: 32px;
    }
    .scale {
      font-size: 11px;
      padding: 4px 7px;
      inset-block-end: 8px;
      inset-inline-end: 8px;
    }
  }
</style>
