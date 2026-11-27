import type { Plan } from '../plan';

export const PLAN_FORMAT = 'khatwa-plan';
/** v2 adds opening ids/heights/sill/mirror and annotations (texts & notes). */
export const PLAN_FORMAT_VERSION = 2;

/** Lossless, versioned data export (units: centimetres). */
export function toJson(plan: Pick<Plan, 'segments' | 'openings' | 'annotations'>): string {
  return JSON.stringify(
    {
      format: PLAN_FORMAT,
      version: PLAN_FORMAT_VERSION,
      units: 'cm',
      origin: { x: 0, y: 0 },
      segments: plan.segments,
      openings: plan.openings,
      annotations: plan.annotations,
    },
    null,
    2,
  );
}
