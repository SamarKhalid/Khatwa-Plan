<script lang="ts" module>
  import type { TextAnnotation } from '@/core/plan';

  export type TextRequest =
    | { mode: 'add'; x: number; y: number }
    | { mode: 'edit'; annotation: TextAnnotation };
</script>

<script lang="ts">
  import { MAX_TEXT_LENGTH, isValidAnnotationText } from '@/core/plan';
  import { presetsForLocale } from '@/core/text-presets';
  import { locale, t } from '@/i18n';

  /**
   * Dialog to add or edit a short text label anywhere on the drawing.
   * Includes BOTH a quick-insert dropdown and 1-tap chips for the most common labels
   * (Door, Window, Bedroom, Living room, Kitchen, Bathroom) so mobile users never hunt.
   */
  let {
    request,
    onadd,
    onupdate,
    ondelete,
    onclose,
  }: {
    request: TextRequest | null;
    onadd: (x: number, y: number, text: string) => void;
    onupdate: (id: string, text: string) => void;
    ondelete: (id: string) => void;
    onclose: () => void;
  } = $props();

  let dialog: HTMLDialogElement;
  let input = $state<HTMLInputElement>();
  let value = $state('');
  let selectedPreset = $state('');
  let invalid = $state(false);

  const presets = $derived(presetsForLocale($locale));
  const quickChips = $derived(presets.slice(0, 6));

  $effect(() => {
    if (request) {
      value = request.mode === 'edit' ? request.annotation.text : '';
      selectedPreset = '';
      invalid = false;
      if (!dialog.open) dialog.showModal();
      setTimeout(() => input?.focus(), 80);
    } else if (dialog.open) {
      dialog.close();
    }
  });

  function applyPreset(label: string) {
    if (!label) return;
    value = label;
    invalid = false;
    selectedPreset = '';
    setTimeout(() => input?.focus(), 20);
  }

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!request) return;
    if (!isValidAnnotationText('text', value)) {
      invalid = true;
      input?.focus();
      return;
    }
    const clean = value.trim();
    const current = request;
    onclose();
    if (current.mode === 'add') {
      onadd(current.x, current.y, clean);
    } else {
      onupdate(current.annotation.id, clean);
    }
  }

  function handleDelete() {
    if (request?.mode !== 'edit') return;
    const id = request.annotation.id;
    onclose();
    ondelete(id);
  }
</script>

<dialog bind:this={dialog} aria-labelledby="text-dialog-title" onclose={() => request && onclose()}>
  {#if request}
    {@const isEdit = request.mode === 'edit'}
    <form onsubmit={submit}>
      <h2 id="text-dialog-title">
        {$t(isEdit ? 'editor.dialog.text.editTitle' : 'editor.dialog.text.addTitle')}
      </h2>

      <label class="field-label" for="text-label-input">{$t('editor.dialog.text.label')}</label>
      <input
        id="text-label-input"
        bind:this={input}
        bind:value
        type="text"
        dir="auto"
        maxlength={MAX_TEXT_LENGTH}
        placeholder={$t('editor.dialog.text.placeholder')}
        aria-invalid={invalid}
        oninput={() => (invalid = false)}
      />

      {#if invalid}
        <p class="error" role="alert">{$t('editor.dialog.text.invalid')}</p>
      {/if}

      <div class="presets">
        <label class="field-label" for="text-preset-select">
          {$t('editor.dialog.text.presetsLabel')}
        </label>
        <select
          id="text-preset-select"
          bind:value={selectedPreset}
          onchange={(e) => applyPreset(e.currentTarget.value)}
        >
          <option value="">{$t('editor.dialog.text.dropdownDefault')}</option>
          {#each presets as item (item.key)}
            <option value={item.label}>{item.label}</option>
          {/each}
        </select>

        <div class="chips" aria-label={$t('editor.dialog.text.presetsLabel')}>
          {#each quickChips as chip (chip.key)}
            <button
              type="button"
              class="chip"
              class:active={value.trim() === chip.label}
              onclick={() => applyPreset(chip.label)}
            >
              {chip.label}
            </button>
          {/each}
        </div>
      </div>

      <div class="buttons">
        {#if isEdit}
          <button type="button" class="danger" onclick={handleDelete}>
            {$t('editor.dialog.text.delete')}
          </button>
        {/if}
        <button type="button" class="cancel" onclick={onclose}>{$t('editor.dialog.cancel')}</button>
        <button type="submit" class="go">
          {$t(isEdit ? 'editor.dialog.text.save' : 'editor.dialog.text.add')}
        </button>
      </div>
    </form>
  {/if}
</dialog>

<style>
  dialog {
    width: min(420px, calc(100% - 20px));
    max-height: 90dvh;
    overflow-y: auto;
    padding: 20px;
  }
  h2 {
    font-size: 19px;
    margin: 0 0 12px;
  }
  .field-label {
    display: block;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
    margin-bottom: 5px;
  }
  input,
  select {
    width: 100%;
    font: inherit;
    font-size: 15px;
    padding: 11px 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
    outline-color: var(--green);
    background: #fff;
    color: var(--ink);
    min-height: 46px;
  }
  input {
    font-size: 17px;
  }
  input[aria-invalid='true'] {
    border-color: var(--danger);
  }
  .error {
    margin: 6px 0 0;
    color: var(--danger);
    font-size: 13px;
  }
  .presets {
    margin-top: 14px;
    padding-top: 12px;
    border-top: 1px solid #edf1ed;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
  }
  .chip {
    background: #f1f6f2;
    color: var(--ink);
    border: 1px solid var(--line);
    padding: 7px 11px;
    border-radius: 999px;
    font-size: 13px;
    font-weight: 600;
    min-height: 36px;
  }
  .chip:hover {
    background: var(--accent);
  }
  .chip.active {
    background: var(--green);
    color: #fff;
    border-color: var(--green);
  }
  .buttons {
    display: flex;
    gap: 8px;
    margin-top: 18px;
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

