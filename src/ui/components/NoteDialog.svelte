<script lang="ts" module>
  import type { NoteAnnotation } from '@/core/plan';

  export type NoteRequest =
    | { mode: 'add'; x: number; y: number }
    | { mode: 'view'; annotation: NoteAnnotation; index: number };
</script>

<script lang="ts">
  import { MAX_NOTE_LENGTH, fmt, isValidAnnotationText } from '@/core/plan';
  import { locale, t } from '@/i18n';

  /**
   * Long-form note modal.
   *  - Tapping a pin opens it in READ mode first so the mobile keyboard stays closed while reading.
   *  - Long-pressing or using the Note button opens it directly in WRITE mode.
   */
  let {
    request,
    onadd,
    onupdate,
    ondelete,
    onclose,
  }: {
    request: NoteRequest | null;
    onadd: (x: number, y: number, text: string) => void;
    onupdate: (id: string, text: string) => void;
    ondelete: (id: string) => void;
    onclose: () => void;
  } = $props();

  let dialog: HTMLDialogElement;
  let textarea = $state<HTMLTextAreaElement>();
  let text = $state('');
  let editing = $state(false);
  let invalid = $state(false);

  $effect(() => {
    if (request) {
      invalid = false;
      if (request.mode === 'add') {
        text = '';
        editing = true;
      } else {
        text = request.annotation.text;
        editing = false;
      }
      if (!dialog.open) dialog.showModal();
      if (request.mode === 'add') {
        setTimeout(() => textarea?.focus(), 80);
      }
    } else if (dialog.open) {
      dialog.close();
    }
  });

  function startEdit() {
    editing = true;
    setTimeout(() => textarea?.focus(), 40);
  }

  function formatDate(timestamp: number): string {
    try {
      return new Intl.DateTimeFormat($locale === 'ar' ? 'ar-EG' : 'en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(timestamp));
    } catch {
      return new Date(timestamp).toLocaleDateString();
    }
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!request) return;
    if (!isValidAnnotationText('note', text)) {
      invalid = true;
      textarea?.focus();
      return;
    }
    const clean = text.trim();
    const current = request;
    onclose();
    if (current.mode === 'add') {
      onadd(current.x, current.y, clean);
    } else {
      onupdate(current.annotation.id, clean);
    }
  }

  function handleDelete() {
    if (request?.mode !== 'view') return;
    const id = request.annotation.id;
    onclose();
    ondelete(id);
  }
</script>

<dialog bind:this={dialog} aria-labelledby="note-dialog-title" onclose={() => request && onclose()}>
  {#if request}
    {@const isView = request.mode === 'view'}
    {#if isView && !editing}
      <!-- Read view for long notes -->
      <div class="head">
        <div>
          <h2 id="note-dialog-title">
            <span class="pin-badge" aria-hidden="true">#{request.index}</span>
            {$t('editor.dialog.note.viewTitle', { n: request.index })}
          </h2>
          <p class="meta">
            {$t('editor.dialog.note.coords', {
              x: fmt(request.annotation.x),
              y: fmt(request.annotation.y),
            })}
            · {formatDate(request.annotation.createdAt)}
          </p>
        </div>
        <button type="button" class="close-x" aria-label={$t('editor.dialog.note.close')} onclick={onclose}>
          ✕
        </button>
      </div>

      <div class="note-body" dir="auto">{request.annotation.text}</div>

      <div class="buttons">
        <button type="button" class="danger" onclick={handleDelete}>
          {$t('editor.dialog.note.delete')}
        </button>
        <button type="button" class="cancel" onclick={onclose}>
          {$t('editor.dialog.note.close')}
        </button>
        <button type="button" class="go" onclick={startEdit}>
          {$t('editor.dialog.note.edit')}
        </button>
      </div>
    {:else}
      <!-- Add / Edit form -->
      <form onsubmit={submit}>
        <h2 id="note-dialog-title">
          {request.mode === 'add'
            ? $t('editor.dialog.note.addTitle')
            : $t('editor.dialog.note.editTitle', { n: request.index })}
        </h2>
        <p class="meta">
          {$t('editor.dialog.note.coords', {
            x: fmt(request.mode === 'add' ? request.x : request.annotation.x),
            y: fmt(request.mode === 'add' ? request.y : request.annotation.y),
          })}
        </p>

        <textarea
          bind:this={textarea}
          bind:value={text}
          rows="5"
          dir="auto"
          maxlength={MAX_NOTE_LENGTH}
          placeholder={$t('editor.dialog.note.placeholder')}
          aria-label={$t('editor.dialog.note.addTitle')}
          aria-invalid={invalid}
          oninput={() => (invalid = false)}
        ></textarea>

        <div class="counter-row">
          {#if invalid}
            <span class="error" role="alert">{$t('editor.dialog.note.invalid')}</span>
          {:else}
            <span></span>
          {/if}
          <span class="count" dir="ltr">{text.length} / {MAX_NOTE_LENGTH}</span>
        </div>

        <div class="buttons">
          {#if isView}
            <button type="button" class="danger" onclick={handleDelete}>
              {$t('editor.dialog.note.delete')}
            </button>
          {/if}
          <button
            type="button"
            class="cancel"
            onclick={() => (isView ? (editing = false) : onclose())}
          >
            {$t('editor.dialog.cancel')}
          </button>
          <button type="submit" class="go">{$t('editor.dialog.note.save')}</button>
        </div>
      </form>
    {/if}
  {/if}
</dialog>

<style>
  dialog {
    width: min(440px, calc(100% - 20px));
    max-height: 90dvh;
    overflow-y: auto;
    padding: 20px;
  }
  .head {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 10px;
  }
  h2 {
    font-size: 18px;
    margin: 0 0 4px;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .pin-badge {
    display: inline-grid;
    place-items: center;
    min-width: 26px;
    height: 26px;
    padding: 0 6px;
    border-radius: 999px;
    background: #f2a93b;
    color: #fff;
    font-size: 12px;
    font-weight: 800;
  }
  .meta {
    margin: 0 0 12px;
    font-size: 12px;
    color: var(--muted);
  }
  .close-x {
    background: #f0f3f0;
    color: var(--muted);
    width: 34px;
    height: 34px;
    border-radius: 999px;
    flex-shrink: 0;
    display: grid;
    place-items: center;
  }
  .note-body {
    background: #f8faf8;
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 14px;
    font-size: 14px;
    line-height: 1.65;
    white-space: pre-wrap;
    word-break: break-word;
    max-height: 45dvh;
    overflow-y: auto;
    user-select: text;
    -webkit-user-select: text;
  }
  textarea {
    width: 100%;
    font: inherit;
    font-size: 15px;
    line-height: 1.55;
    padding: 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
    outline-color: var(--green);
    resize: vertical;
    min-height: 120px;
  }
  textarea[aria-invalid='true'] {
    border-color: var(--danger);
  }
  .counter-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-top: 6px;
    gap: 8px;
  }
  .count {
    font-size: 12px;
    color: var(--muted);
  }
  .error {
    color: var(--danger);
    font-size: 13px;
  }
  .buttons {
    display: flex;
    gap: 8px;
    margin-top: 16px;
  }
  .buttons button {
    flex: 1;
    padding: 12px;
    min-height: 46px;
    border-radius: 11px;
    font-weight: 700;
    font-size: 14px;
  }
  .cancel {
    background: #f0f3f0;
    color: var(--ink);
  }
  .go {
    background: var(--green);
    color: #fff;
  }
  .danger {
    background: var(--danger-bg);
    color: var(--danger);
    flex: 0.75;
  }
</style>

