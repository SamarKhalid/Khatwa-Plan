import { describe, expect, it } from 'vitest';
import { TEXT_PRESETS, presetsForLocale } from '@/core/text-presets';

describe('text presets', () => {
  it('has unique keys and non-empty labels for both English and Arabic', () => {
    const keys = new Set(TEXT_PRESETS.map((p) => p.key));
    expect(keys.size).toBe(TEXT_PRESETS.length);
    for (const preset of TEXT_PRESETS) {
      expect(preset.en.trim()).not.toBe('');
      expect(preset.ar.trim()).not.toBe('');
    }
    expect(presetsForLocale('ar')).toHaveLength(TEXT_PRESETS.length);
    expect(presetsForLocale('en')[0]).toEqual({ key: 'door', label: 'Door' });
  });
});

