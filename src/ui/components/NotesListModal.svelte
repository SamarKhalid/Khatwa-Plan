<script lang="ts">
  import { fmt, type NoteAnnotation } from '@/core/plan';
  import { t } from '@/i18n';

  /**
   * Lists every note pin on the current sheet so the user can quickly jump to and read any note
   * without scanning a huge floor plan manually.
   */
  let {
    open = false,
    notes,
    onselect,
    onclose,
  }: {
    open: boolean;
    notes: readonly NoteAnnotation[];
    onselect: (note: NoteAnnotation, index: number) => void;
    onclose: () => void;
  } = $props();

  let dialog: HTMLDialogElement;

  $effect(() => {
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  });
</script>

<dialog bind:this={dialog} aria-labelledby="notes-modal-title" onclose={() => open && onclose()}>
  <div class="header">
    <h2 id="notes-modal-title">{$t('editor.notesModal.title', { n: notes.length })}</h2>
    <button type="button" class="close-btn" aria-label={$t('history.close')} onclick={onclose}>
      ✕
    </button>
  </div>

  <div class="content">
    {#if notes.length === 0}
      <p class="empty">{$t('editor.notesModal.empty')}</p>
    {:else}
      <ul class="list">
        {#each notes as note, i (note.id)}
          <li class="item">
            <span class="pin">#{i + 1}</span>
            <div class="meta">
              <div class="preview" dir="auto">{note.text}</div>
              <div class="coords">
                {$t('editor.dialog.note.coords', { x: fmt(note.x), y: fmt(note.y) })}
              </div>
            </div>
            <button
              type="button"
              class="jump"
              onclick={() => {
                onclose();
                onselect(note, i + 1);
              }}
            >
              {$t('editor.notesModal.jump')}
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</dialog>

<style>
  dialog {
    width: min(460px, calc(100% - 20px));
    max-height: 80dvh;
    padding: 0;
    display: flex;
    flex-direction: column;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 18px;
    border-bottom: 1px solid var(--line);
  }
  h2 {
    font-size: 17px;
    margin: 0;
  }
  .close-btn {
    background: #f0f3f0;
    padding: 6px 11px;
    border-radius: 999px;
    color: var(--muted);
    min-height: 32px;
  }
  .content {
    padding: 14px 16px;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
  }
  .empty {
    color: var(--muted);
    font-size: 14px;
    text-align: center;
    padding: 20px 8px;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px;
    background: #f8faf8;
    border: 1px solid var(--line);
    border-radius: 12px;
  }
  .pin {
    min-width: 28px;
    height: 28px;
    padding: 0 6px;
    border-radius: 999px;
    background: #f2a93b;
    color: #fff;
    font-size: 12px;
    font-weight: 800;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }
  .meta {
    flex: 1;
    min-width: 0;
  }
  .preview {
    font-size: 13px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .coords {
    font-size: 11px;
    color: var(--muted);
    margin-top: 2px;
  }
  .jump {
    background: var(--green);
    color: #fff;
    padding: 8px 12px;
    border-radius: 9px;
    font-size: 12px;
    font-weight: 700;
    min-height: 36px;
    flex-shrink: 0;
  }
</style>

