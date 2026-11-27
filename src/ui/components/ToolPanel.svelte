<script lang="ts">
  import type { ToolMode } from '@/app/tool-mode';
  import { DIRECTIONS, fmt, type Direction, type LogEntry, type Plan } from '@/core/plan';
  import { t } from '@/i18n';

  /**
   * Side (desktop/landscape) or bottom (mobile portrait) tool panel.
   * Pure presentation: receives the current `plan` + `mode` and forwards user clicks via callbacks.
   */
  let {
    plan,
    mode,
    noteCount,
    onmove,
    onopening,
    ontogglemode,
    onopennotes,
    onopenhelp,
    onstart,
    onexportjson,
  }: {
    plan: Plan;
    mode: ToolMode;
    noteCount: number;
    onmove: (dir: Direction) => void;
    onopening: (type: 'door' | 'window') => void;
    ontogglemode: (target: Exclude<ToolMode, 'navigate'>) => void;
    onopennotes: () => void;
    onopenhelp: () => void;
    onstart: () => void;
    onexportjson: () => void;
  } = $props();

  const dirName = (d: Direction) => $t(`editor.dir.${d}`);
  const recent = $derived(plan.log.slice(-5).reverse());

  /** Translates a structured log entry using the active UI language. */
  function describe(entry: LogEntry): string {
    switch (entry.kind) {
      case 'start':
        return $t('editor.history.start', { x: fmt(entry.x), y: fmt(entry.y) });
      case 'move':
        return $t('editor.history.move', { dir: dirName(entry.dir), length: fmt(entry.length) });
      case 'opening':
        return $t('editor.history.opening', {
          type: $t(entry.type === 'door' ? 'editor.door' : 'editor.window'),
          width: fmt(entry.width),
        });
      case 'jump':
        return $t('editor.history.jump', { x: fmt(entry.x), y: fmt(entry.y) });
      case 'edit-opening':
        return $t('editor.history.editOpening', {
          type: $t(entry.type === 'door' ? 'editor.door' : 'editor.window'),
        });
      case 'annotation': {
        const cap = entry.action.charAt(0).toUpperCase() + entry.action.slice(1);
        const key = `editor.history.${entry.annotation}${cap}` as
          | 'editor.history.textAdd'
          | 'editor.history.textEdit'
          | 'editor.history.textMove'
          | 'editor.history.textRemove'
          | 'editor.history.noteAdd'
          | 'editor.history.noteEdit'
          | 'editor.history.noteMove'
          | 'editor.history.noteRemove';
        return $t(key);
      }
    }
  }
</script>

<aside class="panel">
  <section class="section">
    <div class="status-head">
      <div class="label">{$t('editor.status.label')}</div>
      <button
        type="button"
        class="chip-btn"
        class:active={mode === 'place-pen'}
        aria-pressed={mode === 'place-pen'}
        onclick={() => ontogglemode('place-pen')}
      >
        ✥ {$t('editor.movePen')}
      </button>
    </div>
    <div class="status" aria-live="polite">
      {#if plan.started}
        <b>{$t('editor.status.pen', { x: fmt(plan.x), y: fmt(plan.y) })}</b><br />
        {$t('editor.status.direction', { dir: dirName(plan.dir) })}
      {:else}
        {$t('editor.status.idle')}
      {/if}
    </div>
  </section>

  <section class="section">
    <div class="label">{$t('editor.section.direction')}</div>
    <div class="dpad" dir="ltr">
      {#each DIRECTIONS as dir (dir)}
        <button
          type="button"
          class="dir {dir}"
          aria-label={dirName(dir)}
          onclick={() => onmove(dir)}
        >
          {{ up: '↑', down: '↓', left: '←', right: '→' }[dir]}
        </button>
      {/each}
    </div>
  </section>

  <div class="actions">
    <button type="button" class="door" onclick={() => onopening('door')}>
      🚪 {$t('editor.door')}
    </button>
    <button type="button" onclick={() => onopening('window')}>▤ {$t('editor.window')}</button>
  </div>

  <section class="section">
    <div class="status-head">
      <div class="label">{$t('editor.section.annotate')}</div>
      {#if noteCount > 0}
        <button type="button" class="chip-btn" onclick={onopennotes}>
          📝 {$t('editor.notesCount', { n: noteCount })}
        </button>
      {/if}
    </div>
    <div class="actions annotate">
      <button
        type="button"
        class:active={mode === 'place-text'}
        aria-pressed={mode === 'place-text'}
        onclick={() => ontogglemode('place-text')}
      >
        🔤 {$t('editor.text')}
      </button>
      <button
        type="button"
        class="note-btn"
        class:active={mode === 'place-note'}
        aria-pressed={mode === 'place-note'}
        onclick={() => ontogglemode('place-note')}
      >
        📌 {$t('editor.note')}
      </button>
    </div>
  </section>

  <button type="button" class="primary" onclick={onstart}>{$t('editor.start')}</button>
  <button type="button" class="outline" onclick={onexportjson}>{$t('editor.exportJson')}</button>

  <div class="section history-section">
    <div class="label">{$t('editor.history.label')}</div>
    <div class="history">
      {#each recent as entry, i (plan.log.length - i)}
        <div>• {describe(entry)}</div>
      {:else}
        {$t('editor.history.empty')}
      {/each}
    </div>
  </div>

  <button type="button" class="help-btn" onclick={onopenhelp}>
    <span class="help-badge" aria-hidden="true">?</span>
    <span>{$t('editor.howToUse')}</span>
  </button>
</aside>

<style>
  .panel {
    background: #fff;
    border-inline-start: 1px solid var(--line);
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 11px;
    overflow-y: auto;
    -webkit-overflow-scrolling: touch;
  }
  .section {
    border-block-end: 1px solid #edf1ed;
    padding-block-end: 11px;
  }
  .status-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-block-end: 6px;
  }
  .label {
    font-size: 12px;
    color: var(--muted);
    font-weight: 600;
    margin-block-end: 6px;
  }
  .status-head .label {
    margin-block-end: 0;
  }
  .chip-btn {
    padding: 5px 10px;
    border-radius: 999px;
    background: #edf3ee;
    color: var(--green-dark);
    font-size: 12px;
    font-weight: 700;
    min-height: 30px;
  }
  .chip-btn.active {
    background: var(--green);
    color: #fff;
  }
  .status {
    padding: 10px 12px;
    background: #f5f8f5;
    border-radius: 12px;
    font-size: 13px;
    line-height: 1.5;
  }
  .status b {
    color: var(--green);
  }
  .dpad {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    grid-template-areas:
      '. up .'
      'left down right';
    gap: 7px;
    width: 180px;
    margin: auto;
  }
  .dir {
    height: 48px;
    background: #eef5f0;
    color: #1f5e49;
    border-radius: 12px;
    font-size: 21px;
    font-weight: 700;
    grid-area: var(--area);
  }
  .dir.up {
    --area: up;
  }
  .dir.down {
    --area: down;
  }
  .dir.left {
    --area: left;
  }
  .dir.right {
    --area: right;
  }
  .dir:active,
  .primary:active {
    transform: scale(0.96);
  }
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .actions button {
    padding: 10px 6px;
    border-radius: 12px;
    background: #f1f7f3;
    font-weight: 700;
    color: #245e49;
    min-height: 44px;
    font-size: 14px;
  }
  .actions .door {
    color: #91522d;
    background: #fff4eb;
  }
  .actions .note-btn {
    color: #8a5607;
    background: #fef6e6;
  }
  .actions button.active {
    background: var(--green);
    color: #fff;
  }
  .primary {
    background: var(--green);
    color: #fff;
    border-radius: 12px;
    padding: 12px;
    font-weight: 700;
    min-height: 46px;
    font-size: 14px;
  }
  .outline {
    background: #fff;
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 10px;
    font-weight: 600;
    min-height: 40px;
    font-size: 13px;
  }
  .history {
    font-size: 12px;
    color: var(--muted);
    line-height: 1.7;
    max-height: 120px;
    overflow-y: auto;
  }
  .help-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 10px 12px;
    border-radius: 12px;
    background: #f5f8f5;
    border: 1px solid var(--line);
    color: var(--green-dark);
    font-weight: 700;
    font-size: 13px;
    min-height: 42px;
  }
  .help-btn:hover {
    background: var(--accent);
  }
  .help-badge {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--green);
    color: #fff;
    font-size: 12px;
    font-weight: 800;
    display: grid;
    place-items: center;
  }

  @media (max-width: 768px) and (orientation: portrait) {
    .panel {
      border-inline-start: 0;
      border-block-start: 1px solid var(--line);
      padding: 10px 14px max(14px, env(safe-area-inset-bottom));
      gap: 9px;
    }
    .label {
      margin-block-end: 4px;
    }
    .section {
      padding-block-end: 8px;
    }
    .dpad {
      width: 160px;
      gap: 6px;
    }
    .dir {
      height: 44px;
      font-size: 19px;
    }
    .status {
      padding: 8px 10px;
      font-size: 12px;
    }
    .history {
      max-height: 60px;
    }
  }
  @media (max-height: 500px) and (orientation: landscape) {
    .panel {
      padding: 10px 12px;
      gap: 8px;
    }
    .dpad {
      width: 140px;
      gap: 5px;
    }
    .dir {
      height: 38px;
      font-size: 18px;
    }
  }
</style>

