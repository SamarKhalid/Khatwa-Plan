/**
 * Haptic feedback adapter.
 *
 * Today: the Web Vibration API (works in Android Chrome / WebView; silently ignored on iOS Safari).
 * Later: swap the body for `@capacitor/haptics` when the native shells are added — call sites
 * stay unchanged, which is the whole point of keeping platform APIs behind `platform/`.
 */
export function hapticTap(durationMs = 15): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(durationMs);
    }
  } catch {
    // Haptics are a nicety; never let them break an interaction.
  }
}

