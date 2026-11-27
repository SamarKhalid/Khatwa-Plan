import { describe, expect, it } from 'vitest';
import { resolveShortcut, type KeyInput } from '@/app/shortcuts';

const key = (code: string, mods: Partial<KeyInput> = {}): KeyInput => ({
  code,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe('resolveShortcut', () => {
  it('resolves drawing, tool mode, and edit shortcuts', () => {
    expect(resolveShortcut(key('ArrowUp'))).toEqual({ type: 'move', dir: 'up' });
    expect(resolveShortcut(key('Digit5'))).toEqual({ type: 'move-digit', digit: '5' });
    expect(resolveShortcut(key('KeyD'))).toEqual({ type: 'door' });
    expect(resolveShortcut(key('KeyW'))).toEqual({ type: 'window' });
    expect(resolveShortcut(key('KeyM'))).toEqual({ type: 'mirror-last-door' });
    expect(resolveShortcut(key('KeyP'))).toEqual({ type: 'move-pen' });
    expect(resolveShortcut(key('KeyT'))).toEqual({ type: 'text' });
    expect(resolveShortcut(key('KeyN'))).toEqual({ type: 'note' });
    expect(resolveShortcut(key('Escape'))).toEqual({ type: 'cancel' });
  });

  it('resolves undo/redo/save with Ctrl or Cmd and ignores Alt combinations', () => {
    expect(resolveShortcut(key('KeyZ', { ctrlKey: true }))).toEqual({ type: 'undo' });
    expect(resolveShortcut(key('KeyZ', { metaKey: true, shiftKey: true }))).toEqual({ type: 'redo' });
    expect(resolveShortcut(key('KeyY', { ctrlKey: true }))).toEqual({ type: 'redo' });
    expect(resolveShortcut(key('KeyS', { ctrlKey: true }))).toEqual({ type: 'save' });
    expect(resolveShortcut(key('KeyD', { altKey: true }))).toBeNull();
  });
});

