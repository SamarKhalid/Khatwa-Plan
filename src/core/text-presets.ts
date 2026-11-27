/**
 * Common architectural labels offered as quick presets in the Text tool.
 * Defined once so English and Arabic stay in sync; stored in the plan as the literal text
 * shown at placement time (so labels never change unexpectedly when switching UI language).
 */

export interface TextPreset {
  readonly key: string;
  readonly en: string;
  readonly ar: string;
}

export const TEXT_PRESETS: readonly TextPreset[] = [
  { key: 'door', en: 'Door', ar: 'باب' },
  { key: 'window', en: 'Window', ar: 'شباك' },
  { key: 'bedroom', en: 'Bedroom', ar: 'غرفة نوم' },
  { key: 'living', en: 'Living room', ar: 'صالة' },
  { key: 'kitchen', en: 'Kitchen', ar: 'مطبخ' },
  { key: 'bathroom', en: 'Bathroom', ar: 'حمام' },
  { key: 'corridor', en: 'Corridor', ar: 'ممر' },
  { key: 'stairs', en: 'Stairs', ar: 'سلم' },
  { key: 'balcony', en: 'Balcony', ar: 'بلكونة' },
  { key: 'entrance', en: 'Entrance', ar: 'مدخل' },
  { key: 'storage', en: 'Storage', ar: 'مخزن' },
  { key: 'column', en: 'Column', ar: 'عمود' },
];

/** Presets resolved for a specific UI locale (`ar` or `en`). */
export function presetsForLocale(locale: 'ar' | 'en'): { key: string; label: string }[] {
  return TEXT_PRESETS.map((p) => ({ key: p.key, label: p[locale] }));
}

