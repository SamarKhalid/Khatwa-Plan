/**
 * Canvas painter. Draws the whole scene in layers, bottom to top:
 *   paper → grid → walls → doors/windows → text labels → note pins → snap corners → pen.
 *
 * It is stateless: given the same scene it always draws the same picture. All sizes that should
 * stay readable at any zoom (labels, pins, pen) are in SCREEN pixels; geometry is in world cm.
 */
import { openingShape } from '@/core/geometry';
import { planVertices } from '@/core/hit-test';
import { fmt, type Annotation, type Opening, type Plan, type Point } from '@/core/plan';
import { gridStepCm, toScreen, type Viewport } from './viewport';

/** Translated words the painter needs (the renderer itself is language-agnostic). */
export interface RenderLabels {
  door: string;
  window: string;
  sill: string;
}

export interface RenderScene {
  plan: Plan;
  labels: RenderLabels;
  /** Id of the opening/annotation to highlight (the one being edited or dragged), if any. */
  selectedId: string | null;
  /** Highlight every corner the pen can snap to ("move pen" mode). */
  showSnapPoints: boolean;
  /** Live position override while dragging an annotation (keeps Undo history untouched until drop). */
  dragOverride?: { id: string; x: number; y: number } | null;
}

const FONT_STACK = "system-ui, -apple-system, 'Segoe UI', Roboto, Tahoma, 'Noto Sans Arabic', sans-serif";
/** Font of free text labels. Exported so hit-testing can measure with the exact same metrics. */
export const LABEL_FONT = `600 14px ${FONT_STACK}`;
/** Half the visual height of a text label in px (used for hit-testing). */
export const LABEL_HALF_HEIGHT_PX = 10;
/** Radius of a note pin in px. */
export const NOTE_PIN_RADIUS_PX = 13;

const COLORS = {
  paper: '#fbfcf9',
  gridMinor: '#e8eee8',
  gridMajor: '#d3ddd4',
  axis: '#b9c9bd',
  wall: '#233d31',
  pen: '#176b50',
  selection: '#1a73e8',
  text: '#1d3328',
  halo: '#fbfcf9',
  note: { fill: '#f2a93b', stroke: '#ffffff', text: '#ffffff' },
  snap: '#176b50',
  door: { stroke: '#d07a42', fill: '#fff4eb', text: '#a45b2e' },
  window: { stroke: '#347fb0', fill: '#eaf4fb', text: '#28658f' },
} as const;

/** Width of a free text label in px, measured with the real font. */
export function measureLabelPx(ctx: CanvasRenderingContext2D, text: string): number {
  ctx.save();
  ctx.font = LABEL_FONT;
  const width = ctx.measureText(text).width;
  ctx.restore();
  return width;
}

/** "Door 90 × 210 · Sill 100" — width, then optional height and sill. */
export function openingLabel(o: Opening, labels: RenderLabels): string {
  const name = o.type === 'door' ? labels.door : labels.window;
  let text = `${name} ${fmt(o.width)}`;
  if (o.height !== null) text += ` × ${fmt(o.height)}`;
  if (o.sillHeight !== null) text += ` · ${labels.sill} ${fmt(o.sillHeight)}`;
  return text;
}

// ---------------------------------------------------------------- layers

function drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number, vp: Viewport): void {
  const step = gridStepCm(vp.scale);
  const px = step * vp.scale;
  const strokeLines = (color: string, every: number) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    const startI = Math.floor(-vp.ox / px);
    for (let i = startI; vp.ox + i * px <= w; i++) {
      if (i % every !== 0) continue;
      const x = Math.round(vp.ox + i * px) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    const startJ = Math.floor((vp.oy - h) / px);
    for (let j = startJ; vp.oy - j * px >= 0; j++) {
      if (j % every !== 0) continue;
      const y = Math.round(vp.oy - j * px) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  };

  ctx.lineWidth = 1;
  // Minor lines every `step`, major lines every 5 steps.
  strokeLines(COLORS.gridMinor, 1);
  strokeLines(COLORS.gridMajor, 5);

  // Axes through the origin.
  ctx.strokeStyle = COLORS.axis;
  ctx.beginPath();
  ctx.moveTo(0, Math.round(vp.oy) + 0.5);
  ctx.lineTo(w, Math.round(vp.oy) + 0.5);
  ctx.moveTo(Math.round(vp.ox) + 0.5, 0);
  ctx.lineTo(Math.round(vp.ox) + 0.5, h);
  ctx.stroke();
}

function tracePath(ctx: CanvasRenderingContext2D, vp: Viewport, pts: readonly Point[]): void {
  ctx.beginPath();
  pts.forEach((p, i) => {
    const q = toScreen(vp, p.x, p.y);
    if (i) ctx.lineTo(q.x, q.y);
    else ctx.moveTo(q.x, q.y);
  });
}

function drawWalls(ctx: CanvasRenderingContext2D, vp: Viewport, plan: Plan): void {
  ctx.lineCap = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = COLORS.wall;
  ctx.beginPath();
  for (const s of plan.segments) {
    const a = toScreen(vp, s.x1, s.y1);
    const b = toScreen(vp, s.x2, s.y2);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
}

function drawOpening(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  o: Opening,
  labels: RenderLabels,
  selected: boolean,
): void {
  const palette = o.type === 'door' ? COLORS.door : COLORS.window;
  // Keep frames visible when zoomed out: at least 20 cm or 7 px.
  const thickness = Math.max(20, 7 / vp.scale);
  const shape = openingShape(o, thickness);

  // Selection glow behind the frame.
  if (selected) {
    ctx.save();
    ctx.lineWidth = 6;
    ctx.strokeStyle = `${COLORS.selection}55`;
    tracePath(ctx, vp, shape.rect);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  ctx.lineWidth = 2;
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = selected ? COLORS.selection : palette.stroke;
  ctx.fillStyle = palette.fill;
  tracePath(ctx, vp, shape.rect);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.lineWidth = 1.5;
  if (shape.leaf && shape.arc) {
    tracePath(ctx, vp, shape.leaf);
    ctx.stroke();
    ctx.setLineDash([4, 3]);
    tracePath(ctx, vp, shape.arc);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const g of shape.glass ?? []) {
    tracePath(ctx, vp, g);
    ctx.stroke();
  }

  const a = toScreen(vp, o.x1, o.y1);
  const b = toScreen(vp, o.x2, o.y2);
  ctx.fillStyle = selected ? COLORS.selection : palette.text;
  ctx.font = `12px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(
    openingLabel(o, labels),
    (a.x + b.x) / 2,
    (a.y + b.y) / 2 - (thickness * vp.scale) / 2 - 6,
  );
}

function drawTextLabel(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  a: Annotation,
  selected: boolean,
): void {
  const p = toScreen(vp, a.x, a.y);
  ctx.font = LABEL_FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (selected) {
    const halfW = ctx.measureText(a.text).width / 2 + 6;
    ctx.save();
    ctx.fillStyle = `${COLORS.selection}1f`;
    ctx.strokeStyle = COLORS.selection;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(p.x - halfW, p.y - LABEL_HALF_HEIGHT_PX - 2, halfW * 2, (LABEL_HALF_HEIGHT_PX + 2) * 2, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // White halo keeps text legible over walls and grid lines.
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = COLORS.halo;
  ctx.strokeText(a.text, p.x, p.y);
  ctx.fillStyle = selected ? COLORS.selection : COLORS.text;
  ctx.fillText(a.text, p.x, p.y);
}

function drawNotePin(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  a: Annotation,
  index: number,
  selected: boolean,
): void {
  const p = toScreen(vp, a.x, a.y);
  const r = NOTE_PIN_RADIUS_PX;

  ctx.save();
  ctx.shadowColor = '#15251d40';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = selected ? COLORS.selection : COLORS.note.fill;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.note.stroke;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.stroke();

  // Pins are numbered so they can be referenced on site and in the DXF export.
  ctx.fillStyle = COLORS.note.text;
  ctx.font = `700 12px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(index), p.x, p.y + 0.5);
}

function drawSnapPoints(ctx: CanvasRenderingContext2D, vp: Viewport, plan: Plan): void {
  ctx.lineWidth = 2;
  ctx.strokeStyle = COLORS.snap;
  ctx.fillStyle = '#ffffff';
  for (const v of planVertices(plan)) {
    const p = toScreen(vp, v.x, v.y);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawPen(ctx: CanvasRenderingContext2D, vp: Viewport, plan: Plan): void {
  if (!plan.started) return;
  const p = toScreen(vp, plan.x, plan.y);
  // Outer ring makes "where the next wall starts" obvious at a glance.
  ctx.strokeStyle = `${COLORS.pen}66`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = COLORS.pen;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
  ctx.fill();
}

/** Draws the whole scene. `w`/`h` are CSS pixels (the context is already DPR-scaled). */
export function renderPlan(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  vp: Viewport,
  scene: RenderScene,
): void {
  const { plan, labels, selectedId, dragOverride } = scene;
  const resolveAnnotation = (a: Annotation): Annotation =>
    dragOverride && a.id === dragOverride.id ? { ...a, x: dragOverride.x, y: dragOverride.y } : a;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, w, h);
  drawGrid(ctx, w, h, vp);
  drawWalls(ctx, vp, plan);

  for (const o of plan.openings) drawOpening(ctx, vp, o, labels, o.id === selectedId);

  for (const a of plan.annotations) {
    if (a.kind === 'text') drawTextLabel(ctx, vp, resolveAnnotation(a), a.id === selectedId);
  }
  let noteIndex = 0;
  for (const a of plan.annotations) {
    if (a.kind === 'note') drawNotePin(ctx, vp, resolveAnnotation(a), ++noteIndex, a.id === selectedId);
  }

  if (scene.showSnapPoints) drawSnapPoints(ctx, vp, plan);
  drawPen(ctx, vp, plan);
}
