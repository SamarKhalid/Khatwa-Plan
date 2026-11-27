<script lang="ts">
  import { auth } from '@/auth';
  import { t } from '@/i18n';
  import LanguageSwitcher from './LanguageSwitcher.svelte';

  /**
   * Top app bar: undo/redo, cloud actions (save / saved plans), DXF export, language and account.
   * Pure presentation — every action is delegated to the parent through callbacks.
   */
  let {
    planName,
    canUndo,
    canRedo,
    isGuest,
    onundo,
    onredo,
    onsave,
    onhistory,
    onexportdxf,
  }: {
    planName: string | null;
    canUndo: boolean;
    canRedo: boolean;
    /** Guests see Save/History in a softer "locked" style (tapping explains how to unlock). */
    isGuest: boolean;
    onundo: () => void;
    onredo: () => void;
    onsave: () => void;
    onhistory: () => void;
    onexportdxf: () => void;
  } = $props();

  const accountName = $derived($auth.user?.displayName ?? $auth.user?.email ?? '');
</script>

<header>
  <div class="brand">
    <span class="brand-name">{$t('app.name')}</span>
    {#if planName}
      <span class="plan-title" title={planName}>· {planName}</span>
    {/if}
  </div>

  <div class="top">
    <button
      type="button"
      class="small icon-btn"
      onclick={onundo}
      disabled={!canUndo}
      aria-label={$t('editor.undo')}
      title={$t('editor.undo')}
    >
      <span class="btn-symbol">↩</span>
      <span class="btn-text">{$t('editor.undo')}</span>
    </button>

    <button
      type="button"
      class="small icon-btn"
      onclick={onredo}
      disabled={!canRedo}
      aria-label={$t('editor.redo')}
      title={$t('editor.redo')}
    >
      <span class="btn-symbol">↪</span>
      <span class="btn-text">{$t('editor.redo')}</span>
    </button>

    <!-- Save & History buttons (guarded for guest mode by the parent) -->
    <button
      type="button"
      class="small action-btn"
      class:guest-locked={isGuest}
      onclick={onsave}
      aria-label={$t('editor.save')}
      title={$t('editor.save')}
    >
      <span class="btn-icon" aria-hidden="true">💾</span>
      <span class="btn-text">{$t('editor.save')}</span>
    </button>

    <button
      type="button"
      class="small action-btn"
      class:guest-locked={isGuest}
      onclick={onhistory}
      aria-label={$t('editor.savedPlans')}
      title={$t('editor.savedPlans')}
    >
      <span class="btn-icon" aria-hidden="true">📂</span>
      <span class="btn-text">{$t('editor.savedPlans')}</span>
    </button>

    <button
      type="button"
      class="small strong export-btn"
      onclick={onexportdxf}
      aria-label={$t('editor.exportDxf')}
      title={$t('editor.exportDxf')}
    >
      <span class="dxf-short" aria-hidden="true">DXF</span>
      <span class="btn-text">{$t('editor.exportDxf')}</span>
    </button>

    <LanguageSwitcher />

    <div class="account">
      {#if $auth.status === 'signed-in'}
        {#if $auth.user?.photoURL}
          <img src={$auth.user.photoURL} alt="" width="26" height="26" referrerpolicy="no-referrer" />
        {/if}
        <span class="name">{accountName}</span>
        <button
          type="button"
          class="small signout-btn"
          disabled={$auth.busy}
          onclick={() => void auth.signOut()}
          title={$t('home.signOut')}
        >
          {$t('home.signOut')}
        </button>
      {:else}
        <span class="badge">{$t('home.guestBadge')}</span>
        <button
          type="button"
          class="small strong signin-btn"
          onclick={() => auth.exitGuest()}
          title={$t('home.signInToSave')}
        >
          {$t('home.signInToSave')}
        </button>
      {/if}
    </div>
  </div>
</header>

<style>
  header {
    min-height: 54px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: max(6px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 6px
      max(12px, env(safe-area-inset-left));
    background: #fff;
    border-block-end: 1px solid var(--line);
    flex-shrink: 0;
  }
  .brand {
    font-weight: 800;
    font-size: 17px;
    color: var(--green);
    white-space: nowrap;
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  .plan-title {
    font-size: 13px;
    font-weight: 500;
    color: var(--muted);
    max-width: 130px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .top {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;
    padding: 2px 0;
  }
  .top::-webkit-scrollbar {
    display: none;
  }
  .account {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }
  .account img {
    border-radius: 50%;
    border: 1px solid var(--line);
  }
  .name {
    font-size: 12px;
    max-width: 100px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .badge {
    padding: 3px 8px;
    border-radius: 999px;
    background: var(--accent);
    color: var(--green);
    font-size: 11px;
    font-weight: 700;
  }
  .small {
    background: #edf3ee;
    color: var(--ink);
    padding: 7px 11px;
    border-radius: 9px;
    font-size: 13px;
    white-space: nowrap;
    min-height: 34px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
  }
  .small.strong {
    background: var(--green);
    color: #fff;
    font-weight: 700;
  }
  .action-btn {
    font-weight: 600;
  }
  .action-btn.guest-locked {
    opacity: 0.85;
  }
  .btn-icon,
  .btn-symbol {
    font-size: 14px;
  }
  .dxf-short {
    display: none;
  }

  /* Tablets and phones: icon-only buttons to fit the bar. */
  @media (max-width: 768px) {
    .btn-text,
    .name,
    .plan-title {
      display: none;
    }
    .dxf-short {
      display: inline;
      font-weight: 700;
      font-size: 12px;
    }
    .export-btn,
    .icon-btn,
    .action-btn {
      padding: 6px 9px;
      min-width: 34px;
    }
    .signout-btn,
    .signin-btn {
      padding: 6px 9px;
      font-size: 12px;
    }
    header {
      padding-inline: 8px;
      min-height: 50px;
    }
    .brand-name {
      font-size: 15px;
    }
  }

  /* Phone in landscape: reclaim vertical space. */
  @media (max-height: 500px) and (orientation: landscape) {
    header {
      min-height: 44px;
      padding-block: 4px;
    }
  }
</style>

