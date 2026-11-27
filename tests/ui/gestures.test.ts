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
});

