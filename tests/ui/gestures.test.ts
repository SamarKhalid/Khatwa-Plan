import { describe, expect, it, vi } from 'vitest';
import { GestureRecognizer, type GestureTimers } from '@/ui/gestures';

function createFakeClock() {
  let nextId = 1;
  const tasks = new Map<number, () => void>();
  const timers: GestureTimers = {
    setTimeout: (fn) => {
      const id = nextId++;
      tasks.set(id, fn);
      return id;
    },
    clearTimeout: (handle) => {
      tasks.delete(handle as number);
    },
  };
  const flush = () => {
    for (const [id, fn] of [...tasks.entries()]) {
      tasks.delete(id);
      fn();
    }
  };
  return { timers, flush, pendingCount: () => tasks.size };
}

describe('GestureRecognizer', () => {
  it('recognizes a quick tap within slop', () => {
    const clock = createFakeClock();
    const onTap = vi.fn();
    const g = new GestureRecognizer(
      { onTap, onLongPress: vi.fn(), onPan: vi.fn(), onPinch: vi.fn() },
      { timers: clock.timers },
    );

    g.down(1, 50, 60);
    g.move(1, 53, 62); // < 8px slop
    g.up(1);

    expect(onTap).toHaveBeenCalledWith(50, 60);
    expect(clock.pendingCount()).toBe(0);
  });

  it('transitions to panning when moving beyond slop and suppresses tap/long-press', () => {
    const clock = createFakeClock();
    const onTap = vi.fn();
    const onLongPress = vi.fn();
    const onPan = vi.fn();
    const g = new GestureRecognizer(
      { onTap, onLongPress, onPan, onPinch: vi.fn() },
      { timers: clock.timers },
    );

    g.down(1, 10, 10);
    g.move(1, 30, 10); // > 8px
    clock.flush();
    g.up(1);

    expect(onPan).toHaveBeenCalledWith(20, 0);
    expect(onTap).not.toHaveBeenCalled();
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('fires long press when held and swallows the subsequent release', () => {
    const clock = createFakeClock();
    const onTap = vi.fn();
    const onLongPress = vi.fn();
    const g = new GestureRecognizer(
      { onTap, onLongPress, onPan: vi.fn(), onPinch: vi.fn() },
      { timers: clock.timers },
    );

    g.down(1, 100, 200);
    clock.flush();
    g.up(1);

    expect(onLongPress).toHaveBeenCalledWith(100, 200);
    expect(onTap).not.toHaveBeenCalled();
  });

  it('switches to pinch when a second pointer touches down and cancels long-press', () => {
    const clock = createFakeClock();
    const onLongPress = vi.fn();
    const onPinch = vi.fn();
    const g = new GestureRecognizer(
      { onTap: vi.fn(), onLongPress, onPan: vi.fn(), onPinch },
      { timers: clock.timers },
    );

    g.down(1, 0, 0);
    g.down(2, 100, 0);
    clock.flush();
    g.move(2, 200, 0);

    expect(onLongPress).not.toHaveBeenCalled();
    expect(onPinch).toHaveBeenCalledWith(100, 0, 2);
  });

  it('never fires tap when pointer is cancelled', () => {
    const clock = createFakeClock();
    const onTap = vi.fn();
    const g = new GestureRecognizer(
      { onTap, onLongPress: vi.fn(), onPan: vi.fn(), onPinch: vi.fn() },
      { timers: clock.timers },
    );

    g.down(1, 20, 20);
    g.cancel(1);
    clock.flush();

    expect(onTap).not.toHaveBeenCalled();
  });

  it('claims item drag instead of panning when onDragStart returns true', () => {
    const clock = createFakeClock();
    const onPan = vi.fn();
    const onTap = vi.fn();
    const onDragStart = vi.fn(() => true);
    const onDragMove = vi.fn();
    const onDragEnd = vi.fn();
    const g = new GestureRecognizer(
      { onTap, onLongPress: vi.fn(), onPan, onPinch: vi.fn(), onDragStart, onDragMove, onDragEnd },
      { timers: clock.timers },
    );

    g.down(1, 10, 20);
    g.move(1, 25, 35); // > 8px slop
    g.move(1, 50, 60);
    g.up(1);

    expect(onDragStart).toHaveBeenCalledWith(10, 20);
    expect(onDragMove).toHaveBeenNthCalledWith(1, 25, 35);
    expect(onDragMove).toHaveBeenNthCalledWith(2, 50, 60);
    expect(onDragEnd).toHaveBeenCalledWith(50, 60);
    expect(onPan).not.toHaveBeenCalled();
    expect(onTap).not.toHaveBeenCalled();
  });

  it('falls back to panning when onDragStart returns false', () => {
    const clock = createFakeClock();
    const onPan = vi.fn();
    const onDragStart = vi.fn(() => false);
    const onDragMove = vi.fn();
    const g = new GestureRecognizer(
      { onTap: vi.fn(), onLongPress: vi.fn(), onPan, onPinch: vi.fn(), onDragStart, onDragMove },
      { timers: clock.timers },
    );

    g.down(1, 0, 0);
    g.move(1, 20, 0);
    expect(onDragStart).toHaveBeenCalledWith(0, 0);
    expect(onDragMove).not.toHaveBeenCalled();
    expect(onPan).toHaveBeenCalledWith(20, 0);
  });

  it('cancels an active item drag when a second finger starts pinching or pointer cancels', () => {
    const clock = createFakeClock();
    const onDragCancel = vi.fn();
    const onDragEnd = vi.fn();
    const g = new GestureRecognizer(
      {
        onTap: vi.fn(),
        onLongPress: vi.fn(),
        onPan: vi.fn(),
        onPinch: vi.fn(),
        onDragStart: () => true,
        onDragMove: vi.fn(),
        onDragEnd,
        onDragCancel,
      },
      { timers: clock.timers },
    );

    g.down(1, 0, 0);
    g.move(1, 20, 0); // now dragging
    g.down(2, 100, 0); // pinch begins
    expect(onDragCancel).toHaveBeenCalledTimes(1);
    g.up(2);
    g.up(1);
    expect(onDragEnd).not.toHaveBeenCalled();
  });
});

