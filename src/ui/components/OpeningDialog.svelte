<script lang="ts" module>
  import type { Direction, DoorHinge, DoorSwing, OpeningType } from '@/core/plan';

  export interface OpeningRequest {
    type: OpeningType;
    dir: Direction;
    onconfirm: (result: {
      width: number;
      height: number | null;
      sillHeight: number | null;
      hinge: DoorHinge;
      swing: DoorSwing;
    }) => void;
  }
</script>

<script lang="ts">
  import {
    fmt,
    isValidHeight,
    isValidLength,
    isValidSill,
    parseOptionalNumber,
    vectorOf,
  } from '@/core/plan';
  import { t } from '@/i18n';
  import DoorMirrorPicker from './DoorMirrorPicker.svelte';

  /**
   * Dialog for adding a new door or window along the current drawing direction.
   * Remembers the last height/sill/mirror per opening type so repeated items on site are fast.
   *
   * Note: Svelte 5 binds `<input type="number">` values as `number | string | null`, so inputs
   * are typed `string | number` and parsed via `parseOptionalNumber` (never `.trim()` directly).
   */
  let { request, onclose }: { request: OpeningRequest | null; onclose: () => void } = $props();

  let dialog: HTMLDialogElement;
  let widthInput = $state<HTMLInputElement>();

  let widthVal = $state<string | number>('');
  let heightVal = $state<string | number>('');
  let sillVal = $state<string | number>('');
  let hinge = $state<DoorHinge>('start');
  let swing = $state<DoorSwing>('left');
  let errorKey = $state<
    'editor.dialog.invalid' | 'editor.dialog.invalidHeight' | 'editor.dialog.invalidSill' | null
  >(null);

  // Session memory across additions (never leaks into plan state).
  let lastDoorHeight = '';
  let lastWindowHeight = '';
  let lastWindowSill = '';
  let lastHinge: DoorHinge = 'start';
  let lastSwing: DoorSwing = 'left';

  $effect(() => {
    if (request) {
      widthVal = '';
      heightVal = request.type === 'door' ? lastDoorHeight : lastWindowHeight;
      sillVal = request.type === 'window' ? lastWindowSill : '';
      hinge = lastHinge;
      swing = lastSwing;
      errorKey = null;
      if (!dialog.open) dialog.showModal();
      setTimeout(() => widthInput?.focus(), 80);
    } else if (dialog.open) {
      dialog.close();
    }
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!request) return;

    const width = parseOptionalNumber(widthVal);
    if (width === null || width === 'invalid' || !isValidLength(width)) {
      errorKey = 'editor.dialog.invalid';
      widthInput?.focus();
      return;
    }

    const height = parseOptionalNumber(heightVal);
    if (height === 'invalid' || !isValidHeight(height)) {
      errorKey = 'editor.dialog.invalidHeight';
      return;
    }

    const sillHeight = request.type === 'window' ? parseOptionalNumber(sillVal) : null;
    if (sillHeight === 'invalid' || !isValidSill(sillHeight)) {
      errorKey = 'editor.dialog.invalidSill';
      return;
    }

    // Remember preferences for the next opening of the same type.
    if (request.type === 'door') {
      lastDoorHeight = height !== null ? fmt(height) : '';
      lastHinge = hinge;
      lastSwing = swing;
    } else {
      lastWindowHeight = height !== null ? fmt(height) : '';
      lastWindowSill = sillHeight !== null ? fmt(sillHeight) : '';
    }

    const current = request;
    onclose();
    current.onconfirm({ width, height, sillHeight, hinge, swing });
  }
</script>

<dialog bind:this={dialog} aria-labelledby="opening-title" onclose={() => request && onclose()}>
  {#if request}
    {@const isDoor = request.type === 'door'}
    <form novalidate onsubmit={submit}>
      <h2 id="opening-title">
        {$t(isDoor ? 'editor.dialog.door.title' : 'editor.dialog.window.title')}
      </h2>
      <p class="desc">
        {$t(isDoor ? 'editor.dialog.door.text' : 'editor.dialog.window.text', {
          dir: $t(`editor.dir.${request.dir}`),
        })}
      </p>

      <div class="field">
        <label for="opening-width">{$t('editor.dialog.width')}</label>
        <div class="row">
          <input
            id="opening-width"
            bind:this={widthInput}
            bind:value={widthVal}
            type="number"
            inputmode="decimal"
            step="any"
            min="0"
            placeholder={$t('editor.dialog.widthPlaceholder')}
            aria-invalid={errorKey === 'editor.dialog.invalid'}
            oninput={() => (errorKey = null)}
          />
          <span class="unit">{$t('editor.dialog.unit')}</span>
        </div>
      </div>

      <div class="optional-grid" class:two-cols={!isDoor}>
        <div class="field">
          <label for="opening-height">{$t('editor.dialog.heightOptional')}</label>
          <div class="row">
            <input
              id="opening-height"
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
            <label for="opening-sill">{$t('editor.dialog.sillOptional')}</label>
            <div class="row">
              <input
                id="opening-sill"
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
          dirVec={vectorOf(request.dir)}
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
        <button type="submit" class="go">{$t('editor.dialog.confirm')}</button>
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
    margin: 0 0 4px;
  }
  .desc {
    color: var(--muted);
    font-size: 13px;
    line-height: 1.5;
    margin: 0 0 14px;
  }
  .field {
    margin-bottom: 12px;
  }
  .field label {
    display: block;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
    margin-bottom: 5px;
  }
  .optional-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 10px;
  }
  .optional-grid.two-cols {
    grid-template-columns: 1fr 1fr;
  }
  .row {
    display: flex;
    gap: 6px;
    align-items: center;
  }
  input {
    width: 100%;
    font: inherit;
    font-size: 19px;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: 12px;
    outline-color: var(--green);
    direction: ltr;
    text-align: left;
    min-height: 46px;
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
  @media (max-width: 420px) {
    .optional-grid.two-cols {
      grid-template-columns: 1fr;
      gap: 0;
    }
  }
</style>
