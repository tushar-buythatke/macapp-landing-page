<script lang="ts">
  import { FAQ_ITEMS } from '../lib/content';
  import { reveal } from '../lib/motion';
  import OsIcon from './OsIcon.svelte';

  let openId = $state<string | null>(null);

  function toggleItem(id: string) {
    openId = openId === id ? null : id;
  }
</script>

<section id="faq" class="faq-section">
  <div class="container faq-layout">
    <div class="faq-intro" {@attach reveal()}>
      <h2 class="section-title">
        <span class="tone-ink">Questions</span>
        <span class="tone-muted">and answers.</span>
      </h2>
      <p class="section-lead">
        Practical details about Buyhatke desktop workspaces, platform availability, and preview
        packaging.
      </p>
    </div>

    <div class="faq-list" {@attach reveal(70)}>
      {#each FAQ_ITEMS as item (item.id)}
        <div class={['faq-item', openId === item.id && 'open']}>
          <h3 class="faq-heading">
            <button
              type="button"
              class="faq-trigger"
              id={`faq-q-${item.id}`}
              aria-expanded={openId === item.id}
              aria-controls={`faq-a-${item.id}`}
              onclick={() => toggleItem(item.id)}
            >
              <span>{item.question}</span>
              <span class="faq-chevron" aria-hidden="true">
                <OsIcon name="chevron" size={16} />
              </span>
            </button>
          </h3>

          <div
            id={`faq-a-${item.id}`}
            role="region"
            aria-labelledby={`faq-q-${item.id}`}
            class="faq-panel"
          >
            <div class="faq-panel-inner">
              <p class="faq-answer">{item.answer}</p>
            </div>
          </div>
        </div>
      {/each}
    </div>
  </div>
</section>

<style>
  .faq-section {
    padding: clamp(3.5rem, 6vw, 5.25rem) 0 clamp(2.5rem, 4.5vw, 4rem);
    scroll-margin-top: 82px;
  }

  .faq-layout {
    display: grid;
    grid-template-columns: minmax(0, 0.78fr) minmax(0, 1.22fr);
    gap: clamp(1.75rem, 4.5vw, 4rem);
    align-items: start;
  }

  .faq-intro {
    position: sticky;
    top: 86px;
  }

  .section-title {
    font-family: var(--font-display);
    font-size: clamp(28px, 3vw, 44px);
    font-weight: 520;
    line-height: 1.09;
    letter-spacing: -0.042em;
  }

  .tone-ink {
    color: var(--ink-primary);
  }

  .tone-muted {
    color: var(--ink-muted);
  }

  .section-lead {
    margin-top: 12px;
    font-size: 15px;
    line-height: 1.55;
    color: var(--ink-secondary);
    max-width: 34ch;
  }

  .faq-list {
    border-top: 1px solid var(--border-hairline);
  }

  .faq-item {
    border-bottom: 1px solid var(--border-hairline);
  }

  .faq-heading {
    margin: 0;
  }

  .faq-trigger {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    padding: 16px 0;
    border: 0;
    background: transparent;
    text-align: left;
    font-family: var(--font-display);
    font-size: 15px;
    font-weight: 540;
    line-height: 1.4;
    letter-spacing: -0.018em;
    color: var(--ink-primary);
    transition: color var(--dur-fast) var(--ease-out);
  }

  .faq-trigger:hover {
    color: var(--ink-secondary);
  }

  .faq-chevron {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: var(--ink-muted);
    transition:
      transform var(--dur-med) var(--ease-out),
      color var(--dur-fast) var(--ease-out);
  }

  .faq-item.open .faq-chevron {
    transform: rotate(180deg);
    color: var(--ink-primary);
  }

  .faq-panel {
    display: grid;
    grid-template-rows: 0fr;
    opacity: 0;
    transition:
      grid-template-rows var(--dur-med) var(--ease-out),
      opacity var(--dur-med) var(--ease-out);
  }

  .faq-item.open .faq-panel {
    grid-template-rows: 1fr;
    opacity: 1;
  }

  .faq-panel-inner {
    overflow: hidden;
  }

  .faq-answer {
    padding-bottom: 18px;
    font-size: 15px;
    line-height: 1.55;
    color: var(--ink-secondary);
    max-width: 62ch;
  }

  @media (max-width: 860px) {
    .faq-layout {
      grid-template-columns: 1fr;
      gap: clamp(1.5rem, 4vw, 2.25rem);
    }

    .faq-intro {
      position: static;
    }

    .section-lead {
      max-width: 52ch;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .faq-trigger,
    .faq-chevron,
    .faq-panel {
      transition: none;
    }
  }
</style>
