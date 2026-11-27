import { writable, type Readable } from 'svelte/store';

/**
 * What a tap on the canvas means right now.
 *  - `navigate`   : default — drag pans, tap selects an existing item (opening, text, note).
 *  - `place-pen`  : the next tap moves the drawing pen there ("adjust point").
 *  - `place-text` : the next tap places a text label.
 *  - `place-note` : the next tap places a note pin.
 *
 * Placement modes are one-shot: they return to `navigate` after one successful placement,
 * which keeps the interaction predictable on mobile.
 */
export type ToolMode = 'navigate' | 'place-pen' | 'place-text' | 'place-note';

export interface ToolModeStore extends Readable<ToolMode> {
  set(mode: ToolMode): void;
  /** Switches to `mode`, or back to `navigate` when it is already active (toolbar toggle). */
  toggle(mode: ToolMode): void;
  reset(): void;
}

export function createToolMode(initial: ToolMode = 'navigate'): ToolModeStore {
  const store = writable<ToolMode>(initial);
  return {
    subscribe: store.subscribe,
    set: store.set,
    toggle: (mode) => store.update((current) => (current === mode ? 'navigate' : mode)),
    reset: () => store.set('navigate'),
  };
}

