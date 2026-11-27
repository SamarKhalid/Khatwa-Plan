<script lang="ts">
  import { createEditor } from '@/app/editor';
  import { resolveShortcut } from '@/app/shortcuts';
  import { createToolMode } from '@/app/tool-mode';
  import { auth } from '@/auth';
  import { toDxf } from '@/core/export/dxf';
  import { toJson } from '@/core/export/json';
  import { hitTest, roundToCm, snapPenTarget } from '@/core/hit-test';
  import {
    fmt,
    type Direction,
    type NoteAnnotation,
    type OpeningPatch,
    type OpeningType,
  } from '@/core/plan';
  import { hasContent } from '@/core/serialization';
  import { t } from '@/i18n';
  import { sanitizeFileName, saveFile } from '@/platform/files';
  import { hapticTap } from '@/platform/haptics';
  import { planRepository } from '@/storage';
  import { toast } from '@/ui/toast';
  import AmountDialog, { type AmountRequest } from './AmountDialog.svelte';
  import ConfirmDialog, { type ConfirmRequest } from './ConfirmDialog.svelte';
  import CoordsDialog, { type CoordsRequest } from './CoordsDialog.svelte';
  import EditorHeader from './EditorHeader.svelte';
  import GuestNoticeDialog from './GuestNoticeDialog.svelte';
  import HowToUseModal from './HowToUseModal.svelte';
  import ModeBanner from './ModeBanner.svelte';
  import NoteDialog, { type NoteRequest } from './NoteDialog.svelte';
  import NotesListModal from './NotesListModal.svelte';
  import OpeningDialog, { type OpeningRequest } from './OpeningDialog.svelte';
  import OpeningSheet from './OpeningSheet.svelte';
  import PlanCanvas, { type CanvasPointerInfo } from './PlanCanvas.svelte';
  import SavePlanDialog from './SavePlanDialog.svelte';
  import SavedPlansModal from './SavedPlansModal.svelte';
  import TextDialog, { type TextRequest } from './TextDialog.svelte';
  import Toast from './Toast.svelte';
  import ToolPanel from './ToolPanel.svelte';

  /**
   * Main workspace coordinator.
   * Connects the pure editor store, placement modes, canvas gestures, keyboard shortcuts,
   * dialogs, and cloud persistence — keeping presentation details in child components.
   */

  const editor = createEditor();
  const toolMode = createToolMode();

  let canvasApi: PlanCanvas;

  // Dialog & sheet state
  let amountRequest = $state<AmountRequest | null>(null);
  let openingRequest = $state<OpeningRequest | null>(null);
  let editingOpeningId = $state<string | null>(null);
  let coordsRequest = $state<CoordsRequest | null>(null);
  let textRequest = $state<TextRequest | null>(null);
  let noteRequest = $state<NoteRequest | null>(null);
  let notesListOpen = $state(false);
  let howToUseOpen = $state(false);
  let confirmRequest = $state<ConfirmRequest | null>(null);
  let saveDialogOpen = $state(false);
  let saving = $state(false);
  let historyModalOpen = $state(false);
  let guestNoticeOpen = $state(false);

  const plan = $derived($editor.plan);
  const planId = $derived($editor.planId);
  const planName = $derived($editor.planName);
  const isGuest = $derived($auth.status === 'guest');
  const user = $derived($auth.user);
  const dirName = (d: Direction) => $t(`editor.dir.${d}`);

  const notes = $derived(
    plan.annotations.filter((a): a is NoteAnnotation => a.kind === 'note'),
  );
  const editingOpening = $derived(
    editingOpeningId ? (plan.openings.find((o) => o.id === editingOpeningId) ?? null) : null,
  );
  const selectedId = $derived(
    editingOpening?.id ??
      (textRequest?.mode === 'edit' ? textRequest.annotation.id : null) ??
      (noteRequest?.mode === 'view' ? noteRequest.annotation.id : null),
  );
  const anyModalOpen = $derived(
    Boolean(
      amountRequest ||
        openingRequest ||
        editingOpening ||
        coordsRequest ||
        textRequest ||
        noteRequest ||
        notesListOpen ||
        howToUseOpen ||
        confirmRequest ||
        saveDialogOpen ||
        historyModalOpen ||
        guestNoticeOpen,
    ),
  );

  // ---------------------------------------------------------------- drawing commands

  function ensureStarted(): boolean {
    if (plan.started) return true;
    toast.show('editor.toast.needStart');
    return false;
  }

  function askMove(dir: Direction, initial = '') {
    if (!ensureStarted()) return;
    amountRequest = {
      title: $t('editor.dialog.distance.title'),
      text: $t('editor.dialog.distance.text', { dir: dirName(dir) }),
      initial,
      onconfirm: (value) => editor.move(dir, value),
    };
  }

  function askOpening(type: OpeningType) {
    if (!ensureStarted()) return;
    openingRequest = {
      type,
      dir: plan.dir,
      onconfirm: (res) => editor.addOpening({ type, ...res }),
    };
  }

  function applyOpeningPatch(id: string, patch: OpeningPatch) {
    if (editor.updateOpening(id, patch)) {
      toast.show('editor.toast.openingUpdated');
    }
  }

  function flipLastDoor() {
    toast.show(editor.cycleLastDoorMirror() ? 'editor.toast.doorMirrored' : 'editor.toast.noDoorToMirror');
  }

  function start() {
    const begin = () => {
      toolMode.reset();
      editor.start();
      toast.show('editor.toast.startSet');
    };
    if (!plan.started) return begin();
    confirmRequest = {
      title: $t('editor.confirm.title'),
      text: $t('editor.confirm.text'),
      confirmLabel: $t('editor.confirm.yes'),
      onconfirm: begin,
    };
  }

  function openExactCoords() {
    toolMode.reset();
    coordsRequest = {
      x: plan.x,
      y: plan.y,
      onconfirm: (x, y) => {
        editor.jumpTo(x, y);
        toast.show('editor.toast.penMoved', { x: fmt(x), y: fmt(y) });
      },
    };
  }

  function undo() {
    toast.show(editor.undo() ? 'editor.toast.undone' : 'editor.toast.nothingToUndo');
  }

  function redo() {
    toast.show(editor.redo() ? 'editor.toast.redone' : 'editor.toast.nothingToRedo');
  }

  // ---------------------------------------------------------------- canvas gestures

  function openNoteView(note: NoteAnnotation, index?: number) {
    const resolvedIndex = index ?? notes.findIndex((n) => n.id === note.id) + 1;
    noteRequest = { mode: 'view', annotation: note, index: Math.max(1, resolvedIndex) };
  }

  function handleCanvasTap(info: CanvasPointerInfo) {
    const mode = $toolMode;

    if (mode === 'place-pen') {
      const { point } = snapPenTarget(plan, info.world, info.toleranceCm);
      editor.jumpTo(point.x, point.y);
      toolMode.reset();
      toast.show('editor.toast.penMoved', { x: fmt(point.x), y: fmt(point.y) });
      return;
    }

    if (mode === 'place-text') {
      const p = roundToCm(info.world);
      toolMode.reset();
      textRequest = { mode: 'add', x: p.x, y: p.y };
      return;
    }

    if (mode === 'place-note') {
      const p = roundToCm(info.world);
      toolMode.reset();
      noteRequest = { mode: 'add', x: p.x, y: p.y };
      return;
    }

    // Default `navigate` mode: tap existing doors, windows, texts, or note pins to inspect/edit.
    const hit = hitTest(plan, info.world, {
      tolerance: info.toleranceCm,
      measureText: info.measureText,
    });
    if (!hit) return;

    if (hit.kind === 'opening') {
      editingOpeningId = hit.id;
      return;
    }

    const ann = plan.annotations.find((a) => a.id === hit.id);
    if (!ann) return;
    if (ann.kind === 'text') {
      textRequest = { mode: 'edit', annotation: ann };
    } else {
      openNoteView(ann);
    }
  }

  function handleCanvasLongPress(info: CanvasPointerInfo) {
    hapticTap(20);
    toolMode.reset();
    const p = roundToCm(info.world);
    noteRequest = { mode: 'add', x: p.x, y: p.y };
  }

  function handleMoveAnnotation(id: string, x: number, y: number) {
    const ann = plan.annotations.find((a) => a.id === id);
    if (!ann) return;
    if (editor.updateAnnotation(id, { x, y })) {
      toast.show(ann.kind === 'text' ? 'editor.toast.textMoved' : 'editor.toast.noteMoved');
    }
  }

  // ---------------------------------------------------------------- cloud save & export

  function handleSaveClick() {
    if (isGuest || !user) {
      guestNoticeOpen = true;
      return;
    }
    if (!hasContent(plan)) {
      toast.show('editor.toast.emptyPlan');
      return;
    }
    saveDialogOpen = true;
  }

  function handleHistoryClick() {
    if (isGuest || !user) {
      guestNoticeOpen = true;
      return;
    }
    historyModalOpen = true;
  }

  async function executeSave(name: string, asNew: boolean) {
    if (!user) return;
    saving = true;
    try {
      const targetId = asNew ? null : planId;
      const result = await planRepository.save(user.uid, plan, name, targetId);
      editor.setName(name ? name.trim() : null);
      editor.setPlanId(result.id);
      saveDialogOpen = false;
      toast.show(targetId ? 'editor.toast.updated' : 'editor.toast.saved');
    } catch {
      toast.show('editor.toast.saveFailed');
    } finally {
      saving = false;
    }
  }

  function exportDxf() {
    const base = sanitizeFileName(planName || 'plan', 'plan');
    saveFile(toDxf(plan), `${base}.dxf`, 'application/dxf');
    toast.show('editor.toast.dxfExported');
  }

  function exportJson() {
    const base = sanitizeFileName(planName || 'plan-data', 'plan-data');
    saveFile(toJson(plan), `${base}.json`, 'application/json');
    toast.show('editor.toast.jsonExported');
  }

  // ---------------------------------------------------------------- keyboard shortcuts

  function onKeydown(e: KeyboardEvent) {
    const typing = e.target instanceof HTMLElement && e.target.matches('input, textarea, select');
    if (anyModalOpen || typing) return;

    const cmd = resolveShortcut(e);
    if (!cmd) return;
    e.preventDefault();

    switch (cmd.type) {
      case 'undo':
        undo();
        break;
      case 'redo':
        redo();
        break;
      case 'save':
        handleSaveClick();
        break;
      case 'move':
        askMove(cmd.dir);
        break;
      case 'move-digit':
        askMove(plan.dir, cmd.digit);
        break;
      case 'door':
        askOpening('door');
        break;
      case 'window':
        askOpening('window');
        break;
      case 'mirror-last-door':
        flipLastDoor();
        break;
      case 'start':
        start();
        break;
      case 'home':
        canvasApi.goHome();
        break;
      case 'move-pen':
        toolMode.toggle('place-pen');
        break;
      case 'text':
        toolMode.toggle('place-text');
        break;
      case 'note':
        toolMode.toggle('place-note');
        break;
      case 'cancel':
        toolMode.reset();
        break;
    }
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="shell">
  <EditorHeader
    {planName}
    canUndo={$editor.canUndo}
    canRedo={$editor.canRedo}
    {isGuest}
    onundo={undo}
    onredo={redo}
    onsave={handleSaveClick}
    onhistory={handleHistoryClick}
    onexportdxf={exportDxf}
  />

  <main class="layout">
    <PlanCanvas
      bind:this={canvasApi}
      {plan}
      mode={$toolMode}
      {selectedId}
      ontap={handleCanvasTap}
      onlongpress={handleCanvasLongPress}
      onmoveannotation={handleMoveAnnotation}
    >
      <ModeBanner
        mode={$toolMode}
        oncancel={() => toolMode.reset()}
        onexactcoords={openExactCoords}
      />
    </PlanCanvas>

    <ToolPanel
      {plan}
      mode={$toolMode}
      noteCount={notes.length}
      onmove={(dir) => askMove(dir)}
      onopening={(type) => askOpening(type)}
      ontogglemode={(target) => toolMode.toggle(target)}
      onopennotes={() => (notesListOpen = true)}
      onopenhelp={() => (howToUseOpen = true)}
      onstart={start}
      onexportjson={exportJson}
    />
  </main>
</div>

<AmountDialog request={amountRequest} onclose={() => (amountRequest = null)} />
<OpeningDialog request={openingRequest} onclose={() => (openingRequest = null)} />
<OpeningSheet
  opening={editingOpening}
  onapply={applyOpeningPatch}
  onclose={() => (editingOpeningId = null)}
/>
<CoordsDialog request={coordsRequest} onclose={() => (coordsRequest = null)} />
<TextDialog
  request={textRequest}
  onadd={(x, y, text) => {
    if (editor.addAnnotation({ kind: 'text', x, y, text })) toast.show('editor.toast.textAdded');
  }}
  onupdate={(id, text) => {
    if (editor.updateAnnotation(id, { text })) toast.show('editor.toast.textUpdated');
  }}
  ondelete={(id) => {
    if (editor.removeAnnotation(id)) toast.show('editor.toast.textDeleted');
  }}
  onclose={() => (textRequest = null)}
/>
<NoteDialog
  request={noteRequest}
  onadd={(x, y, text) => {
    if (editor.addAnnotation({ kind: 'note', x, y, text })) toast.show('editor.toast.noteAdded');
  }}
  onupdate={(id, text) => {
    if (editor.updateAnnotation(id, { text })) toast.show('editor.toast.noteUpdated');
  }}
  ondelete={(id) => {
    if (editor.removeAnnotation(id)) toast.show('editor.toast.noteDeleted');
  }}
  onclose={() => (noteRequest = null)}
/>
<NotesListModal
  open={notesListOpen}
  {notes}
  onselect={(note, index) => {
    canvasApi.panTo(note.x, note.y);
    openNoteView(note, index);
  }}
  onclose={() => (notesListOpen = false)}
/>
<ConfirmDialog request={confirmRequest} onclose={() => (confirmRequest = null)} />
<SavePlanDialog
  open={saveDialogOpen}
  initialName={planName ?? ''}
  {planId}
  {saving}
  onconfirm={(name, asNew) => void executeSave(name, asNew)}
  onclose={() => (saveDialogOpen = false)}
/>
{#if user}
  <SavedPlansModal
    open={historyModalOpen}
    userId={user.uid}
    onopen={(loadedPlan, loadedName, loadedId) => {
      toolMode.reset();
      editor.load(loadedPlan, loadedName, loadedId);
      canvasApi.goHome(true);
    }}
    onclose={() => (historyModalOpen = false)}
  />
{/if}
<GuestNoticeDialog open={guestNoticeOpen} onclose={() => (guestNoticeOpen = false)} />
<HowToUseModal open={howToUseOpen} onclose={() => (howToUseOpen = false)} />
<Toast />

<style>
  .shell {
    height: 100dvh;
    width: 100%;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .layout {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: 1fr 310px;
    width: 100%;
    max-width: 1280px;
    margin: 0 auto;
  }

  /* Mobile Portrait Layout */
  @media (max-width: 768px) and (orientation: portrait) {
    .layout {
      grid-template-columns: 1fr;
      grid-template-rows: 52% 48%;
    }
  }

  /* Mobile Landscape Layout */
  @media (max-height: 500px) and (orientation: landscape) {
    .layout {
      grid-template-columns: 1fr 260px;
      grid-template-rows: 1fr;
    }
  }
</style>
