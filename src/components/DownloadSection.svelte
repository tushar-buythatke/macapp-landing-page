<script lang="ts">
  import { DOWNLOAD_OPTIONS, type ResolvedDownloadOption } from '../lib/platform';
  import { observeReducedMotion } from '../lib/motion';
  import OsIcon from './OsIcon.svelte';

  interface Props {
    activeDownload: ResolvedDownloadOption | null;
    isMobile: boolean;
    hasDownloads: boolean;
  }

  let { activeDownload, isMobile, hasDownloads }: Props = $props();
  let detectedId = $derived(!isMobile && activeDownload ? activeDownload.id : null);

  let sectionEl: HTMLElement | undefined = $state();
  let reducedMotion = $state(false);
  let scrollEntry = $state(1);

  let copyState = $state<'idle' | 'copied' | 'failed'>('idle');
  let copyFeedback = $state('');
  let manualCopyUrl = $state('');
  let copyResetTimer = 0;

  $effect(() => {
    return observeReducedMotion((isReduced) => {
      reducedMotion = isReduced;
      if (isReduced) {
        scrollEntry = 1;
      }
    });
  });

  // Fluid reversible scroll-linked arrival from Feature Gallery into Downloads.
  $effect(() => {
    if (reducedMotion || typeof window === 'undefined') {
      scrollEntry = 1;
      return;
    }

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const node = sectionEl;
      if (!node) return;
      const vh = window.innerHeight || 1;
      const { top } = node.getBoundingClientRect();
      const start = vh * 0.96;
      const end = vh * 0.24;
      scrollEntry = Math.max(0, Math.min(1, (start - top) / Math.max(1, start - end)));
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  });

  let sectionStyle = $derived(reducedMotion ? '--dp: 1;' : `--dp: ${scrollEntry.toFixed(4)};`);

  $effect(() => {
    return () => {
      if (copyResetTimer) {
        window.clearTimeout(copyResetTimer);
      }
    };
  });

  async function copyDesktopLink() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const cleanUrl = new URL(window.location.href);
    cleanUrl.search = '';
    cleanUrl.hash = '#download';
    const targetUrl = cleanUrl.toString();
    let copied = false;

    if (window.isSecureContext && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(targetUrl);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied) {
      let textarea: HTMLTextAreaElement | null = null;
      try {
        textarea = document.createElement('textarea');
        textarea.value = targetUrl;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '0';
        textarea.style.left = '-9999px';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus({ preventScroll: true });
        textarea.select();
        textarea.setSelectionRange(0, targetUrl.length);
        copied = document.execCommand('copy') === true;
      } catch {
        copied = false;
      } finally {
        textarea?.remove();
      }
    }

    if (copyResetTimer) {
      window.clearTimeout(copyResetTimer);
      copyResetTimer = 0;
    }

    if (copied) {
      copyState = 'copied';
      manualCopyUrl = '';
      copyFeedback = 'Desktop download link copied.';
      copyResetTimer = window.setTimeout(() => {
        copyState = 'idle';
        copyFeedback = '';
        copyResetTimer = 0;
      }, 3200);
    } else {
      copyState = 'failed';
      manualCopyUrl = targetUrl;
      copyFeedback = 'Clipboard unavailable. Copy the link below manually.';
    }
  }
</script>

<section id="download" class="download-section" bind:this={sectionEl} style={sectionStyle}>
  <div class="download-bg" aria-hidden="true"></div>

  <div class="container download-inner">
    <div class="download-header">
      <div class="header-copy">
        <h2 class="section-title">
          <span class="tone-ink">Install Buyhatke</span>
          <span class="tone-muted">Preview.</span>
        </h2>
        <p class="section-lead">
          {#if !hasDownloads}
            Desktop preview builds for macOS, Windows, and Linux are published per release.
          {:else if isMobile}
            Buyhatke runs on macOS, Windows, and Linux computers. Review all four desktop builds
            below or open this page on your computer to install.
          {:else}
            Preview builds for macOS, Windows, and Linux.
          {/if}
        </p>
      </div>

      {#if !isMobile && activeDownload?.available}
        <div class="header-cta">
          <a
            class="btn-primary"
            href={activeDownload.href}
            download={activeDownload.filename}
          >
            <OsIcon name={activeDownload.osIcon} size={16} />
            <span>{activeDownload.buttonLabel}</span>
          </a>
        </div>
      {/if}

      <div class={['mobile-copy-wrap', isMobile && 'is-mobile-device']}>
        <button
          type="button"
          class={['copy-link-btn', copyState === 'copied' && 'is-copied']}
          onclick={copyDesktopLink}
        >
          {#if copyState === 'copied'}
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5 13l4 4L19 7" />
            </svg>
            <span>Link copied</span>
          {:else}
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
              <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
            </svg>
            <span>Copy desktop link</span>
          {/if}
        </button>

        <span
          class={['copy-feedback', copyState === 'failed' && 'is-error']}
          role="status"
          aria-live="polite"
        >
          {copyFeedback}
        </span>

        {#if copyState === 'failed' && manualCopyUrl}
          <input
            type="text"
            class="manual-copy-input"
            readonly
            value={manualCopyUrl}
            aria-label="Desktop download page link"
            onclick={(event) => event.currentTarget.select()}
          />
        {/if}
      </div>
    </div>

    <div class="builds-surface">
      <ul class="builds-list" aria-label="All desktop preview downloads">
        {#each DOWNLOAD_OPTIONS as option (option.id)}
          <li class="build-item">
            {#if option.available}
              <a
                class={[
                  'build-row',
                  'is-available',
                  option.id === detectedId && 'is-detected'
                ]}
                href={option.href}
                download={option.filename}
              >
                <div class="build-platform">
                  <span class="build-icon" aria-hidden="true">
                    <OsIcon name={option.osIcon} size={17} />
                  </span>
                  <div class="build-title-wrap">
                    <span class="build-name">{option.name}</span>
                    {#if option.id === detectedId}
                      <span class="detected-note">This device</span>
                    {/if}
                  </div>
                </div>

                <div class="build-specs">
                  <span class="build-req">{option.requirement} · {option.architecture}</span>
                  <span class="build-file">
                    {option.filename}{#if option.sizeLabel}{' · '}<span class="tabular-nums">{option.sizeLabel}</span>{/if}{' · '}{option.statusLine}
                  </span>
                </div>

                <span class="build-cta">
                  <span>Download</span>
                  <OsIcon name="download" size={14} />
                </span>
              </a>
            {:else}
              <div
                class={[
                  'build-row',
                  'is-upcoming',
                  option.id === detectedId && 'is-detected'
                ]}
                aria-disabled="true"
              >
                <div class="build-platform">
                  <span class="build-icon" aria-hidden="true">
                    <OsIcon name={option.osIcon} size={17} />
                  </span>
                  <div class="build-title-wrap">
                    <span class="build-name">{option.name}</span>
                    {#if option.id === detectedId}
                      <span class="detected-note">This device</span>
                    {/if}
                  </div>
                </div>

                <div class="build-specs">
                  <span class="build-req">{option.requirement} · {option.architecture}</span>
                  <span class="build-file">{option.statusLine}</span>
                </div>

                <span class="build-upcoming">Coming soon</span>
              </div>
            {/if}
          </li>
        {/each}
      </ul>

      <div class="preview-notice">
        <p>
          <strong>About preview builds.</strong> The macOS package is not yet notarized and the
          Windows executable is currently unsigned, so your operating system may show a standard
          verification notice. Official signed and notarized releases are planned for upcoming
          stable versions.
        </p>
      </div>
    </div>
  </div>
</section>

<style>
  .download-section {
    --dp: 1;
    position: relative;
    padding-block: clamp(3.75rem, 6.5vw, 5.5rem);
    scroll-margin-top: 76px;
    overflow: clip;
  }

  .download-bg {
    mask-image: linear-gradient(transparent, black 23%, black 85%, transparent);
    -webkit-mask-image: linear-gradient(transparent, black 23%, black 85%, transparent);
    position: absolute;
    inset: -24px 0 0;
    z-index: 0;
    pointer-events: none;
    background:
      radial-gradient(54% 62% at 14% 20%, rgba(164, 198, 255, 0.56), transparent 72%),
      radial-gradient(50% 60% at 52% 10%, rgba(210, 196, 255, 0.5), transparent 74%),
      radial-gradient(52% 64% at 88% 28%, rgba(255, 200, 228, 0.52), transparent 72%),
      radial-gradient(54% 58% at 32% 92%, rgba(255, 234, 174, 0.52), transparent 72%),
      linear-gradient(180deg, var(--bg-canvas) 0%, #f4f5fc 18%, #f4f5fc 82%, var(--bg-canvas) 100%);
    transform: translate3d(0, calc((1 - var(--dp, 1)) * -20px), 0);
    opacity: calc(0.45 + var(--dp, 1) * 0.55);
    will-change: transform, opacity;
  }

  .download-inner {
    position: relative;
    z-index: 1;
  }

  .download-header {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px;
    transform: translate3d(0, calc((1 - var(--dp, 1)) * 16px), 0);
    opacity: calc(0.55 + var(--dp, 1) * 0.45);
    will-change: transform, opacity;
  }

  .header-copy {
    max-width: 600px;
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
    margin-top: 10px;
    font-size: 15px;
    line-height: 1.55;
    color: var(--ink-secondary);
    max-width: 48ch;
  }

  .header-cta {
    flex-shrink: 0;
  }

  .mobile-copy-wrap {
    display: none;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    width: 100%;
  }

  .mobile-copy-wrap.is-mobile-device {
    display: flex;
  }

  .copy-link-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-height: 38px;
    padding: 0 14px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border-subtle);
    background: rgb(255 255 255 / 0.84);
    color: var(--ink-primary);
    font-size: 13.5px;
    font-weight: 550;
    transition:
      background-color var(--dur-fast) var(--ease-out),
      border-color var(--dur-fast) var(--ease-out),
      color var(--dur-fast) var(--ease-out);
  }

  .copy-link-btn:hover {
    background: #ffffff;
    border-color: var(--border-strong);
  }

  .copy-link-btn.is-copied {
    border-color: rgb(8 122 82 / 0.32);
    background: rgb(8 122 82 / 0.08);
    color: var(--semantic-drop);
  }

  .copy-feedback {
    font-size: 13px;
    line-height: 1.4;
    color: var(--ink-secondary);
  }

  .copy-feedback:empty {
    display: none;
  }

  .copy-feedback.is-error {
    color: #8c2f39;
  }

  .manual-copy-input {
    width: 100%;
    min-height: 38px;
    padding: 6px 12px;
    border-radius: 10px;
    border: 1px solid var(--border-subtle);
    background: #ffffff;
    color: var(--ink-primary);
    font-size: 13px;
  }

  .download-section .btn-primary {
    min-height: 42px;
    padding: 0 19px;
    font-size: 14px;
    font-weight: 550;
    gap: 8px;
    background: #090b12;
    border-color: #090b12;
    box-shadow: 0 4px 14px rgb(23 24 77 / 0.14);
  }

  .download-section .btn-primary:hover {
    background: #202435;
    border-color: #202435;
    box-shadow: 0 6px 18px rgb(23 24 77 / 0.2);
  }

  .builds-surface {
    margin-top: clamp(1.5rem, 3vw, 2.25rem);
    border-radius: 22px;
    background: rgba(255, 255, 255, 0.86);
    border: 1px solid var(--border-glass);
    backdrop-filter: blur(22px) saturate(1.4);
    -webkit-backdrop-filter: blur(22px) saturate(1.4);
    box-shadow:
      0 1px 2px rgba(9, 11, 18, 0.04),
      0 20px 48px -18px rgba(28, 34, 86, 0.16);
    overflow: hidden;
    transform: translate3d(0, calc((1 - var(--dp, 1)) * 22px), 0)
      scale(calc(0.986 + var(--dp, 1) * 0.014));
    opacity: calc(0.6 + var(--dp, 1) * 0.4);
    will-change: transform, opacity;
  }

  .builds-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .build-item {
    border-bottom: 1px solid var(--border-hairline);
  }

  .build-row {
    display: grid;
    grid-template-columns: minmax(175px, 0.9fr) minmax(0, 1.8fr) auto;
    align-items: center;
    gap: 12px 20px;
    padding: 14px clamp(18px, 2.5vw, 26px);
    text-decoration: none;
    transition: background-color var(--dur-fast) var(--ease-out);
  }

  .build-row.is-available:hover {
    background: rgba(242, 245, 255, 0.78);
  }

  .build-row.is-detected {
    background: rgba(238, 242, 255, 0.48);
  }

  .build-row.is-upcoming {
    cursor: default;
  }

  .build-platform {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .build-icon {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    display: grid;
    place-items: center;
    flex-shrink: 0;
    background: var(--bg-surface);
    border: 1px solid var(--border-hairline);
    color: var(--ink-primary);
  }

  .build-row.is-upcoming .build-icon {
    color: var(--ink-muted);
    background: rgba(255, 255, 255, 0.65);
  }

  .build-title-wrap {
    display: flex;
    flex-direction: column;
    gap: 1px;
    min-width: 0;
  }

  .build-name {
    font-family: var(--font-display);
    font-size: 15px;
    font-weight: 560;
    line-height: 1.3;
    color: var(--ink-primary);
    letter-spacing: -0.02em;
  }

  .build-row.is-upcoming .build-name {
    color: var(--ink-secondary);
  }

  .detected-note {
    font-size: 12px;
    font-weight: 600;
    line-height: 1.3;
    color: var(--cobalt-vivid);
  }

  .build-specs {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .build-req {
    font-size: 13.5px;
    line-height: 1.45;
    color: var(--ink-secondary);
  }

  .build-file {
    font-size: 13px;
    line-height: 1.45;
    color: var(--ink-muted);
    word-break: break-word;
  }

  .build-cta {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    min-height: 36px;
    padding: 0 15px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border-subtle);
    background: var(--bg-surface);
    color: var(--ink-primary);
    font-size: 13.5px;
    font-weight: 520;
    white-space: nowrap;
    transition:
      background-color var(--dur-fast) var(--ease-out),
      color var(--dur-fast) var(--ease-out),
      border-color var(--dur-fast) var(--ease-out);
  }

  .build-row.is-available:hover .build-cta {
    background: #090b12;
    border-color: #090b12;
    color: var(--ink-inverse);
  }

  .build-upcoming {
    font-size: 13.5px;
    font-weight: 500;
    color: var(--ink-muted);
    white-space: nowrap;
    text-align: right;
  }

  .preview-notice {
    padding: 14px clamp(18px, 2.5vw, 26px);
    background: rgba(248, 249, 253, 0.78);
  }

  .preview-notice p {
    font-size: 13.5px;
    line-height: 1.55;
    color: var(--ink-secondary);
    max-width: 78ch;
  }

  .preview-notice strong {
    color: var(--ink-primary);
    font-weight: 600;
  }

  @media (max-width: 820px) {
    .mobile-copy-wrap {
      display: flex;
    }

    .build-row {
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 10px 14px;
      padding: 16px 18px;
    }

    .build-name {
      font-size: 15.5px;
      font-weight: 600;
    }

    .build-req {
      font-size: 14px;
      color: #2c3349;
    }

    .build-file {
      font-size: 13.5px;
      color: #4c556e;
    }

    .build-cta {
      min-height: 40px;
      padding: 0 16px;
      font-size: 14px;
      font-weight: 560;
    }

    .build-specs {
      grid-column: 1 / -1;
      order: 3;
      padding-left: 48px;
    }

    .build-cta,
    .build-upcoming {
      order: 2;
    }

    .preview-notice p {
      font-size: 14px;
    }
  }

  @media (max-width: 480px) {
    .build-specs {
      padding-left: 0;
    }
  }

  @media (max-width: 380px) {
    .build-row {
      padding: 14px;
      gap: 8px 10px;
    }

    .build-platform {
      gap: 9px;
    }

    .build-icon {
      width: 32px;
      height: 32px;
    }

    .build-name {
      font-size: 14.5px;
    }

    .build-cta {
      min-height: 38px;
      padding: 0 12px;
      font-size: 13px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .download-bg,
    .download-header,
    .builds-surface {
      transform: none !important;
      opacity: 1 !important;
      will-change: auto;
    }

    .build-row,
    .build-cta,
    .copy-link-btn,
    .download-section .btn-primary {
      transition: none;
    }
  }
</style>
