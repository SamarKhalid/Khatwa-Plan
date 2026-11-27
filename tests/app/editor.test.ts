import { describe, expect, it } from 'vitest';
import { get } from 'svelte/store';
import { createEditor } from '@/app/editor';
import { move, startPlan } from '@/core/plan';

function makeTestEditor() {
  let seq = 0;
  return createEditor(undefined, null, null, {
    createId: () => `id-${++seq}`,
    now: () => 1700000000000 + seq,
  });
}

describe('editor store', () => {
  it('starts fresh without planId or planName', () => {
    const editor = makeTestEditor();
    expect(get(editor).planId).toBeNull();
    expect(get(editor).planName).toBeNull();

    editor.start();
    expect(get(editor).planId).toBeNull();
    expect(get(editor).plan.started).toBe(true);
  });

  it('loads an existing plan preserving its id and name', () => {
    const editor = makeTestEditor();
    const existingPlan = move(startPlan(), 'right', 200);

    editor.load(existingPlan, 'Floor 1', 'plan-123');
    const view = get(editor);
    expect(view.planId).toBe('plan-123');
    expect(view.planName).toBe('Floor 1');
    expect(view.plan.x).toBe(200);
  });

  it('updates planId and resets them when starting a new plan', () => {
    const editor = makeTestEditor();
    editor.start();
    editor.setPlanId('new-doc-id');
    editor.setName('Office Layout');
    expect(get(editor).planId).toBe('new-doc-id');
    expect(get(editor).planName).toBe('Office Layout');

    editor.start();
    expect(get(editor).planId).toBeNull();
    expect(get(editor).planName).toBeNull();
  });

  it('supports jumpTo, openings, mirror cycling, annotations, and undo/redo', () => {
    const editor = makeTestEditor();
    editor.start();
    expect(editor.jumpTo(120, 80)).toBe(true);
    expect(get(editor).plan).toMatchObject({ x: 120, y: 80 });

    const doorId = editor.addOpening({ type: 'door', width: 90, height: 210 });
    expect(doorId).toBe('id-1');
    expect(editor.cycleLastDoorMirror()).toBe(true);
    expect(get(editor).plan.openings[0]).toMatchObject({ hinge: 'start', swing: 'right' });

    const noteId = editor.addAnnotation({ kind: 'note', x: 50, y: 50, text: 'Site check' });
    expect(noteId).toBe('id-2');
    expect(editor.updateAnnotation(noteId!, { text: 'Updated note' })).toBe(true);
    expect(get(editor).plan.annotations[0]?.text).toBe('Updated note');

    // Undo restores previous text
    expect(editor.undo()).toBe(true);
    expect(get(editor).plan.annotations[0]?.text).toBe('Site check');
    expect(editor.redo()).toBe(true);
    expect(get(editor).plan.annotations[0]?.text).toBe('Updated note');

    expect(editor.removeAnnotation(noteId!)).toBe(true);
    expect(get(editor).plan.annotations).toHaveLength(0);
  });
});
