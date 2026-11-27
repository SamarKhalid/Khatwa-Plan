<script lang="ts" module>
  export interface CoordsRequest {
    /** Pre-filled values (usually the current pen position). */
    x: number;
    y: number;
    onconfirm: (x: number, y: number) => void;
  }
</script>

<script lang="ts">
  import { fmt } from '@/core/plan';
  import { t } from '@/i18n';

  /**
   * "Move pen to exact coordinates" — the precise alternative to tapping on the canvas.
   * Negative values are allowed (points left of / below the origin).
   */
  let { request, onclose }: { request: CoordsRequest | null; onclose: () => void } = $props();

  let dialog: HTMLDialogElement;
  let xInput = $state<HTMLInputElement>();
  let x = $state('');
  let y = $state('');
  let invalid = $state(false);

  $effect(() => {
    if (request) {
      x = fmt(request.x);
      y = fmt(request.y);
      invalid = false;
      if (!dialog.open) dialog.showModal();
      // Small delay lets the mobile keyboard open smoothly after the dialog animates in.
      setTimeout(() => xInput?.select(), 80);
    } else if (dialog.open) {
      dialog.close();
    }
  });

  /** Accepts "12.5" and "-30"; rejects empty strings (Number('') would be 0). */
  const parse = (v: string): number | null => {
    const trimmed = v.trim();
    const n = Number(trimmed);
    return trimmed !== '' && Number.isFinite(n) ? n : null;
  };

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const nx = parse(x);
    const ny = parse(y);
    if (nx === null || ny === null) {
      invalid = true;
      return;
    }
    const current = request;
    onclose();
    current?.onconfirm(nx, ny);
  }
</script>

<dialog bind:this={dialog} aria-labelledby="coords-title" onclose={() => request && onclose()}>
  <form onsubmit={submit}>
    <h2 id="coords-title">{$t('editor.dialog.coords.title')}</h2>
    <p class="desc">{$t('editor.dialog.coords.text')}</p>

    <div class="fields" dir="ltr">
      <label>
        <span>X</span>
        <input
          bind:this={xInput}
          bind:value={x}
          type="text"
          inputmode="decimal"
          aria-invalid={invalid}
          oninput={() => (invalid = false)}
        />
      </label>
      <label>
        <span>Y</span>
        <input
          bind:value={y}
          type="text"
          inputmode="decimal"
          aria-invalid={invalid}
          oninput={() => (invalid = false)}
        />
      </label>
      <span class="unit">{$t('editor.dialog.unit')}</span>
    </div>

    {#if invalid}
      <p class="error" role="alert">{$t('editor.dialog.coords.invalid')}</p>
    {/if}

    <div class="buttons">
      <button type="button" class="cancel" onclick={onclose}>{$t('editor.dialog.cancel')}</button>
      <button type="submit" class="go">{$t('editor.dialog.coords.confirm')}</button>
    </div>
  </form>
</dialog>

<style>
  dialog {
    width: min(380px, calc(100% - 24px));
    padding: 22px;
  }
  h2 {
    font-size: 19px;
    margin: 0 0 6px;
  }
  .desc {
    color: var(--muted);
    font-size: 14px;
    line-height: 1.5;
    margin: 0 0 16px;
  }
  .fields {
    display: flex;
    gap: 8px;
    align-items: flex-end;
  }
  label {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    font-weight: 700;
    color: var(--muted);
  }
  input {
    width: 100%;
    font: inherit;
    font-size: 20px;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
    outline-color: var(--green);
    min-height: 48px;
    color: var(--ink);
  }
  input[aria-invalid='true'] {
    border-color: var(--danger);
  }
  .unit {
    color: var(--muted);
    font-weight: 600;
    padding-block-end: 14px;
  }
  .error {
    margin: 8px 0 0;
    color: var(--danger);
    font-size: 13px;
  }
  .buttons {
    display: flex;
    gap: 8px;
    margin-top: 20px;
  }
  .buttons button {
    flex: 1;
    padding: 12px;
    min-height: 48px;
    border-radius: 11px;
    font-weight: 700;
    font-size: 15px;
  }
  .cancel {
    background: #f0f3f0;
    color: var(--ink);
  }
  .go {
    background: var(--green);
    color: #fff;
  }
</style>

