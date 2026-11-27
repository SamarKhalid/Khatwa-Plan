<script lang="ts">
  import type { ToolMode } from '@/app/tool-mode';
  import { t } from '@/i18n';

  /**
   * Floating hint shown while a placement tool is active, e.g. "Tap where to place the text".
   * Always offers a way out (Cancel) — and for "move pen", a precise alternative (exact coords).
   */
  let {
    mode,
    oncancel,
    onexactcoords,
  }: {
    mode: ToolMode;
    oncancel: () => void;
    onexactcoords?: () => void;
  } = $props();

  const MESSAGES = {
    'place-pen': 'editor.mode.placePen',
    'place-text': 'editor.mode.placeText',
    'place-note': 'editor.mode.placeNote',
  } as const;
</script>

{#if mode !== 'navigate'}
  <div class="banner" role="status" aria-live="polite">
    <span class="msg">{$t(MESSAGES[mode])}</span>
    <div class="actions">
      {#if mode === 'place-pen' && onexactcoords}
        <button type="button" class="link" onclick={onexactcoords}>{$t('editor.mode.exactCoords')}</button>
      {/if}
      <button type="button" class="cancel" onclick={oncancel}>{$t('editor.mode.cancel')}</button>
    </div>
  </div>
{/if}

<style>
  .banner {
    position: absolute;
    inset-block-start: 56px;
    inset-inline: 12px;
    margin-inline: auto;
    max-width: 520px;
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    justify-content: space-between;
    padding: 10px 12px;
    background: #22362cf0;
    color: #fff;
    border-radius: 14px;
    box-shadow: 0 6px 20px #15251d40;
    font-size: 13px;
    line-height: 1.4;
    animation: drop 0.18s ease-out;
    z-index: 5;
  }
  .msg {
    flex: 1 1 180px;
  }
  .actions {
    display: flex;
    gap: 6px;
    flex-shrink: 0;
  }
  button {
    min-height: 36px;
    padding: 6px 12px;
    border-radius: 10px;
    font-size: 13px;
    font-weight: 700;
  }
  .link {
    background: #ffffff1f;
    color: #fff;
  }
  .cancel {
    background: #fff;
    color: var(--ink);
  }
  @keyframes drop {
    from {
      opacity: 0;
      transform: translateY(-6px);
    }
  }
  @media (max-width: 640px) {
    .banner {
      inset-block-start: 48px;
      inset-inline: 8px;
      padding: 8px 10px;
      font-size: 12px;
    }
  }
</style>

