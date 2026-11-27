import type { Direction } from '@/core/plan';

/**
 * Keyboard shortcuts as DATA: a pure function maps a key event to an editor command.
 * The editor component decides how to execute each command. Keeping this pure means the whole
 * shortcut table is unit-testable and easy to extend (or make user-configurable later).
 */
export type ShortcutCommand =
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'save' }
  | { type: 'move'; dir: Direction }
  /** A digit typed while idle: move in the current direction, pre-filling the amount. */
  | { type: 'move-digit'; digit: string }
  | { type: 'door' }
  | { type: 'window' }
  | { type: 'start' }
  | { type: 'home' }
  | { type: 'move-pen' }
  | { type: 'mirror-last-door' }
  | { type: 'text' }
  | { type: 'note' }
  | { type: 'cancel' };

/** The subset of `KeyboardEvent` we need (lets tests pass plain objects). */
export interface KeyInput {
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

const ARROWS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

const SINGLE_KEYS: Record<string, ShortcutCommand> = {
  KeyD: { type: 'door' },
  KeyW: { type: 'window' },
  KeyS: { type: 'start' },
  KeyP: { type: 'move-pen' },
  KeyM: { type: 'mirror-last-door' },
  KeyT: { type: 'text' },
  KeyN: { type: 'note' },
  Backspace: { type: 'undo' },
  Home: { type: 'home' },
  Escape: { type: 'cancel' },
};

/** Uses `code` (physical key) so shortcuts work the same on Arabic and English keyboard layouts. */
export function resolveShortcut(e: KeyInput): ShortcutCommand | null {
  if (e.altKey) return null;

  if (e.ctrlKey || e.metaKey) {
    if (e.code === 'KeyZ') return e.shiftKey ? { type: 'redo' } : { type: 'undo' };
    if (e.code === 'KeyY') return { type: 'redo' };
    if (e.code === 'KeyS') return { type: 'save' };
    return null;
  }

  const arrow = ARROWS[e.code];
  if (arrow) return { type: 'move', dir: arrow };

  const digit = /^(?:Digit|Numpad)(\d)$/.exec(e.code);
  if (digit?.[1]) return { type: 'move-digit', digit: digit[1] };

  return SINGLE_KEYS[e.code] ?? null;
}

