<script lang="ts">
  import {
    fmt,
    isValidHeight,
    isValidSill,
    parseOptionalNumber,
    type DoorHinge,
    type DoorSwing,
    type Opening,
    type OpeningPatch,
  } from '@/core/plan';
  import { t } from '@/i18n';
  import DoorMirrorPicker from './DoorMirrorPicker.svelte';

  /**
   * Bottom-sheet (mobile) / centered dialog (desktop) for editing an existing door or window
   * after tapping it on the canvas: change its height, sill height (windows), or 4-way mirror (doors).
   */
  let {
    opening,
    onapply,
    onclose,
  }: {
    opening: Opening | null;
    onapply: (id: string, patch: OpeningPatch) => void;
    onclose: () => void;
  } = $props();

  let dialog: HTMLDialogElement;
  let heightVal = $state<string | number>('');
  let sillVal = $state<string | number>('');
  let hinge = $state<DoorHinge>('start');
  let swing = $state<DoorSwing>('left');
  let errorKey = $state<'editor.dialog.invalidHeight' | 'editor.dialog.invalidSill' | null>(null);

  $effect(() => {
    if (opening) {
      heightVal = opening.height !== null ? fmt(opening.height) : '';
      sillVal = opening.sillHeight !== null ? fmt(opening.sillHeight) : '';
      hinge = opening.hinge;
      swing = opening.swing;
      errorKey = null;
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!opening) return;

    const height = parseOptionalNumber(heightVal);
    if (height === 'invalid' || !isValidHeight(height)) {
      errorKey = 'editor.dialog.invalidHeight';
      return;
    }

    const sillHeight = opening.type === 'window' ? parseOptionalNumber(sillVal) : null;
    if (sillHeight === 'invalid' || !isValidSill(sillHeight)) {
      errorKey = 'editor.dialog.invalidSill';
      return;
    }

    const patch: OpeningPatch =
      opening.type === 'door' ? { height, hinge, swing } : { height, sillHeight };

    const id = opening.id;
    onclose();
    onapply(id, patch);
  }
</script>

<dialog bind:this={dialog} class="sheet" aria-labelledby="sheet-title" onclose={() => opening && onclose()}>
  {#if opening}
    {@const isDoor = opening.type === 'door'}
    <form novalidate onsubmit={submit}>
      <div class="head">
        <div>
          <h2 id="sheet-title">
            {$t('editor.opening.editTitle', {
              type: $t(isDoor ? 'editor.door' : 'editor.window'),
            })}
          </h2>
          <p class="summary">
            {$t('editor.opening.widthSummary', { width: fmt(opening.width) })}
          </p>
        </div>
        <button type="button" class="close-x" aria-label={$t('editor.dialog.cancel')} onclick={onclose}>
          ✕
        </button>
      </div>

      <div class="fields" class:two-cols={!isDoor}>
        <div class="field">
          <label for="edit-opening-height">{$t('editor.dialog.heightOptional')}</label>
          <div class="row">
            <input
              id="edit-opening-height"
              bind:value={heightVal}
              type="number"
              inputmode="decimal"
              step="any"
              min="0"
              placeholder={$t('editor.dialog.heightPlaceholder')}
              aria-invalid={errorKey === 'editor.dialog.invalidHeight'}
              oninput={() => (errorKey = null)}
            />
            <span class="unit">{$t('editor.dialog.unit')}</span>
          </div>
        </div>

        {#if !isDoor}
          <div class="field">
            <label for="edit-opening-sill">{$t('editor.dialog.sillOptional')}</label>
            <div class="row">
              <input
                id="edit-opening-sill"
                bind:value={sillVal}
                type="number"
                inputmode="decimal"
                step="any"
                min="0"
                placeholder={$t('editor.dialog.sillPlaceholder')}
                aria-invalid={errorKey === 'editor.dialog.invalidSill'}
                oninput={() => (errorKey = null)}
              />
              <span class="unit">{$t('editor.dialog.unit')}</span>
            </div>
          </div>
        {/if}
      </div>

      {#if isDoor}
        <DoorMirrorPicker
          dirVec={[opening.x2 - opening.x1, opening.y2 - opening.y1]}
          {hinge}
          {swing}
          onchange={(h, s) => {
            hinge = h;
            swing = s;
          }}
        />
      {/if}

      {#if errorKey}
        <p class="error" role="alert">{$t(errorKey)}</p>
      {/if}

      <div class="buttons">
        <button type="button" class="cancel" onclick={onclose}>{$t('editor.dialog.cancel')}</button>
        <button type="submit" class="go">{$t('editor.opening.apply')}</button>
      </div>
    </form>
  {/if}
</dialog>

<style>
  dialog.sheet {
    width: min(420px, calc(100% - 20px));
    max-height: 90dvh;
    overflow-y: auto;
    padding: 20px;
  }
  .head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
  }
  h2 {
    font-size: 18px;
    margin: 0 0 2px;
  }
  .summary {
    margin: 0;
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
  .fields {
    display: grid;
    grid-template-columns: 1fr;
    gap: 10px;
  }
  .fields.two-cols {
    grid-template-columns: 1fr 1fr;
  }
  .field label {
    display: block;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
    margin-bottom: 5px;
  }
  .row {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  input {
    width: 100%;
    font: inherit;
    font-size: 18px;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
    outline-color: var(--green);
    direction: ltr;
    text-align: left;
    min-height: 44px;
    background: #fff;
  }
  input[aria-invalid='true'] {
    border-color: var(--danger);
  }
  .unit {
    color: var(--muted);
    font-weight: 600;
    font-size: 13px;
  }
  .error {
    margin: 8px 0 0;
    color: var(--danger);
    font-size: 13px;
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

  /* Native mobile bottom-sheet ergonomics on phones */
  @media (max-width: 640px) {
    dialog.sheet {
      margin: auto auto 0 !important;
      width: 100% !important;
      max-width: 100% !important;
      border-radius: 20px 20px 0 0 !important;
      padding: 18px 16px max(18px, env(safe-area-inset-bottom)) !important;
    }
    .fields.two-cols {
      grid-template-columns: 1fr;
    }
  }
</style>

