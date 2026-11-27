/** Pure viewport math (no DOM). `scale` is screen pixels per centimetre. */
export interface Viewport {
  /** Screen position of world (0,0). */
  ox: number;
  oy: number;
  scale: number;
}

export const MIN_SCALE = 0.15;
export const MAX_SCALE = 4;
export const DEFAULT_SCALE = 0.8;

export const clampScale = (s: number): number => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));

/** Returns a viewport whose centre displays `(worldX, worldY)` (defaults to the origin). */
export function centeredOn(
  width: number,
  height: number,
  worldX: number,
  worldY: number,
  scale = DEFAULT_SCALE,
): Viewport {
  return { ox: width / 2 - worldX * scale, oy: height / 2 + worldY * scale, scale };
}

export function centered(width: number, height: number, scale = DEFAULT_SCALE): Viewport {
  return centeredOn(width, height, 0, 0, scale);
}

export function pan(vp: Viewport, dx: number, dy: number): Viewport {
  return { ...vp, ox: vp.ox + dx, oy: vp.oy + dy };
}

/** Zooms by `factor` keeping the world point under screen (mx, my) fixed. */
export function zoomAt(vp: Viewport, mx: number, my: number, factor: number): Viewport {
  const scale = clampScale(vp.scale * factor);
  const k = scale / vp.scale;
  return { scale, ox: mx + (vp.ox - mx) * k, oy: my + (vp.oy - my) * k };
}

/** World (cm, +Y up) → screen (CSS px, +Y down). */
export function toScreen(vp: Viewport, x: number, y: number): { x: number; y: number } {
  return { x: vp.ox + x * vp.scale, y: vp.oy - y * vp.scale };
}

/** Screen (CSS px relative to the canvas) → world (cm). Exact inverse of `toScreen`. */
export function toWorld(vp: Viewport, sx: number, sy: number): { x: number; y: number } {
  return { x: (sx - vp.ox) / vp.scale, y: (vp.oy - sy) / vp.scale };
}

/** Converts a distance in screen pixels to centimetres at the current zoom (for hit tolerances). */
export function pxToCm(vp: Viewport, px: number): number {
  return px / vp.scale;
}

const GRID_STEPS_CM = [1, 5, 10, 50, 100, 500, 1000, 5000] as const;
const MIN_GRID_PX = 14;

/** Smallest "nice" grid step (cm) that is still at least MIN_GRID_PX apart on screen. */
export function gridStepCm(scale: number): number {
  return GRID_STEPS_CM.find((s) => s * scale >= MIN_GRID_PX) ?? GRID_STEPS_CM[GRID_STEPS_CM.length - 1]!;
}

