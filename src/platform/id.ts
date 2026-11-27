/**
 * Unique ID generator for plan items (openings, texts, notes).
 *
 * Lives in `platform/` because it depends on the host's crypto API. `crypto.randomUUID()` exists
 * in all modern browsers and in Capacitor's Android/iOS WebViews (secure contexts). Older
 * WebViews fall back to `getRandomValues`, which is universally available.
 */
export function createId(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === 'function') return c.randomUUID();

  const bytes = new Uint8Array(16);
  c.getRandomValues(bytes);
  // RFC 4122 version 4 layout.
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

