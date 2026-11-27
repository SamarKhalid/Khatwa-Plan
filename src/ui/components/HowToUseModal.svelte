<script lang="ts">
  import { t } from '@/i18n';
  import type { MessageKey } from '@/i18n/locales/en';

  /**
   * User guide modal opened from the sidebar "How to use" button.
   * Replaces the long static paragraphs that previously cluttered the sidebar, keeping the main
   * workspace clean on phones while putting clear step-by-step instructions one tap away.
   */
  let { open = false, onclose }: { open: boolean; onclose: () => void } = $props();

  let dialog: HTMLDialogElement;

  interface GuideStep {
    readonly icon: string;
    readonly titleKey: MessageKey;
    readonly descKey: MessageKey;
  }

  /** Data-driven feature cards — easy to extend as new capabilities are added. */
  const GUIDE_STEPS: readonly GuideStep[] = [
    { icon: '✏️', titleKey: 'help.draw.title', descKey: 'help.draw.desc' },
    { icon: '✥', titleKey: 'help.movePen.title', descKey: 'help.movePen.desc' },
    { icon: '🚪', titleKey: 'help.openings.title', descKey: 'help.openings.desc' },
    { icon: '🔤', titleKey: 'help.text.title', descKey: 'help.text.desc' },
    { icon: '📌', titleKey: 'help.notes.title', descKey: 'help.notes.desc' },
    { icon: '🧭', titleKey: 'help.canvas.title', descKey: 'help.canvas.desc' },
    { icon: '💾', titleKey: 'help.export.title', descKey: 'help.export.desc' },
  ];

  $effect(() => {
    if (open) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  });
</script>

<dialog bind:this={dialog} aria-labelledby="help-modal-title" onclose={() => open && onclose()}>
  <div class="header">
    <div class="title-wrap">
      <span class="badge-icon" aria-hidden="true">?</span>
      <div>
        <h2 id="help-modal-title">{$t('help.title')}</h2>
        <p class="subtitle">{$t('help.subtitle')}</p>
      </div>
    </div>
    <button type="button" class="close-btn" aria-label={$t('help.close')} onclick={onclose}>
      ✕
    </button>
  </div>

  <div class="content">
    <ul class="steps">
      {#each GUIDE_STEPS as step (step.titleKey)}
        <li class="step">
          <div class="step-icon" aria-hidden="true">{step.icon}</div>
          <div class="step-body">
            <h3>{$t(step.titleKey)}</h3>
            <p>{$t(step.descKey)}</p>
          </div>
        </li>
      {/each}
    </ul>

    <section class="shortcuts" aria-label={$t('help.shortcuts.title')}>
      <h3>⌨️ {$t('help.shortcuts.title')}</h3>
      <div class="shortcut-list">
        <div>{$t('help.shortcuts.arrows')}</div>
        <div>{$t('help.shortcuts.digits')}</div>
        <div>{$t('help.shortcuts.items')}</div>
        <div>{$t('help.shortcuts.edit')}</div>
      </div>
    </section>
  </div>

  <div class="footer">
    <button type="button" class="done-btn" onclick={onclose}>{$t('help.close')}</button>
  </div>
</dialog>

<style>
  dialog {
    width: min(520px, calc(100% - 20px));
    max-height: 88dvh;
    padding: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 16px 18px;
    border-bottom: 1px solid var(--line);
    background: #fff;
    flex-shrink: 0;
  }
  .title-wrap {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .badge-icon {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--green);
    font-weight: 800;
    font-size: 16px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
  }
  h2 {
    font-size: 18px;
    margin: 0;
  }
  .subtitle {
    margin: 2px 0 0;
    font-size: 12px;
    color: var(--muted);
  }
  .close-btn {
    background: #f0f3f0;
    padding: 7px 12px;
    border-radius: 999px;
    color: var(--muted);
    min-height: 34px;
    flex-shrink: 0;
  }
  .content {
    padding: 14px 16px;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .step {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 12px;
    background: #f8faf8;
    border: 1px solid var(--line);
    border-radius: 14px;
  }
  .step-icon {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: #fff;
    border: 1px solid var(--line);
    display: grid;
    place-items: center;
    font-size: 18px;
    flex-shrink: 0;
  }
  .step-body {
    flex: 1;
    min-width: 0;
  }
  h3 {
    margin: 0 0 4px;
    font-size: 14px;
    color: var(--ink);
  }
  .step-body p {
    margin: 0;
    font-size: 13px;
    color: var(--muted);
    line-height: 1.55;
  }
  .shortcuts {
    padding: 12px 14px;
    border-radius: 14px;
    background: #f3f7f4;
    border: 1px solid var(--line);
  }
  .shortcuts h3 {
    margin-bottom: 6px;
  }
  .shortcut-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--muted);
    line-height: 1.5;
  }
  .footer {
    padding: 12px 16px max(14px, env(safe-area-inset-bottom));
    border-top: 1px solid var(--line);
    background: #fff;
    flex-shrink: 0;
  }
  .done-btn {
    width: 100%;
    min-height: 46px;
    border-radius: 12px;
    background: var(--green);
    color: #fff;
    font-weight: 700;
    font-size: 15px;
  }
  .done-btn:hover {
    background: var(--green-dark);
  }
</style>

