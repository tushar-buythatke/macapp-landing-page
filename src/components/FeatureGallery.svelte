<script lang="ts">
  import { onMount } from 'svelte';
  import { WORKSPACES, type WorkspaceItem } from '../lib/content';
  import { observeReducedMotion } from '../lib/motion';
  import { isConstrainedNetwork, observeConstrainedNetwork } from '../lib/network';
  import EditorialScene, { type EditorialSceneConfig } from './EditorialScene.svelte';
  import ScreenshotLightbox from './ScreenshotLightbox.svelte';

  function findWorkspace(id: WorkspaceItem['id']): WorkspaceItem {
    return WORKSPACES.find((w) => w.id === id) ?? WORKSPACES[0];
  }

  // Ordered to match the 4 editorial scenes, plus Home for complete lightbox browsing.
  const orderedWorkspaces: readonly WorkspaceItem[] = [
    findWorkspace('product'),
    findWorkspace('history'),
    findWorkspace('flights'),
    findWorkspace('hotels'),
    findWorkspace('deals'),
    findWorkspace('gifts'),
    findWorkspace('medicine'),
    findWorkspace('tools'),
    findWorkspace('home')
  ];

  const SCENES: readonly EditorialSceneConfig[] = [
    {
      id: 'price-history',
      eyebrow: 'Price history',
      headline: 'Is today a good time to buy?',
      body: 'Check a product’s current price against its 90-day curve, lowest point and deal score before ordering.',
      tint: 'rgb(184 166 255 / 0.34)',
      tintSoft: 'rgb(142 194 255 / 0.24)',
      align: 'media-left',
      wipe: 'up',
      frames: [
        {
          workspaceIndex: 0,
          stepLabel: 'Product view',
          screenshot: orderedWorkspaces[0].screenshot,
          screenshotAlt: orderedWorkspaces[0].screenshotAlt,
          focalOrigin: '64% 48%',
          focalScale: 1.15
        },
        {
          workspaceIndex: 1,
          stepLabel: '90-day graph',
          screenshot: orderedWorkspaces[1].screenshot,
          screenshotAlt: orderedWorkspaces[1].screenshotAlt,
          focalOrigin: '58% 64%',
          focalScale: 1.2
        }
      ]
    },
    {
      id: 'travel-compare',
      eyebrow: 'Flights & Hotels',
      headline: 'What if you flew a day later?',
      body: 'Scan nearby fares on routes like BLR to DEL, or compare nightly rates across booking sites for stays in Goa.',
      tint: 'rgb(138 202 255 / 0.34)',
      tintSoft: 'rgb(198 182 255 / 0.24)',
      align: 'media-right',
      wipe: 'left',
      frames: [
        {
          workspaceIndex: 2,
          stepLabel: 'Flights',
          screenshot: orderedWorkspaces[2].screenshot,
          screenshotAlt: orderedWorkspaces[2].screenshotAlt,
          focalOrigin: '72% 32%',
          focalScale: 1.2
        },
        {
          workspaceIndex: 3,
          stepLabel: 'Hotels',
          screenshot: orderedWorkspaces[3].screenshot,
          screenshotAlt: orderedWorkspaces[3].screenshotAlt,
          focalOrigin: '58% 36%',
          focalScale: 1.17
        }
      ]
    },
    {
      id: 'deals-and-gifts',
      eyebrow: 'Deals & Gift cards',
      headline: 'Find a deal. Pay less with a gift card.',
      body: 'Filter verified price drops by store and category, or pick up discounted gift cards for brands you already buy.',
      tint: 'rgb(255 186 168 / 0.34)',
      tintSoft: 'rgb(238 168 234 / 0.24)',
      align: 'media-left',
      wipe: 'right',
      frames: [
        {
          workspaceIndex: 4,
          stepLabel: 'Live deals',
          screenshot: orderedWorkspaces[4].screenshot,
          screenshotAlt: orderedWorkspaces[4].screenshotAlt,
          focalOrigin: '54% 48%',
          focalScale: 1.17
        },
        {
          workspaceIndex: 5,
          stepLabel: 'Gift cards',
          screenshot: orderedWorkspaces[5].screenshot,
          screenshotAlt: orderedWorkspaces[5].screenshotAlt,
          focalOrigin: '54% 58%',
          focalScale: 1.17
        }
      ]
    },
    {
      id: 'local-prices',
      eyebrow: 'Local prices',
      headline: 'Compare prices close to home.',
      body: 'Check pharmacy prices for medicines by PIN code, or switch from the sidebar to compare food, groceries and rides.',
      tint: 'rgb(122 216 206 / 0.32)',
      tintSoft: 'rgb(174 196 255 / 0.24)',
      align: 'media-right',
      wipe: 'up',
      frames: [
        {
          workspaceIndex: 6,
          stepLabel: 'Medicine',
          screenshot: orderedWorkspaces[6].screenshot,
          screenshotAlt: orderedWorkspaces[6].screenshotAlt,
          focalOrigin: '52% 62%',
          focalScale: 1.18
        },
        {
          workspaceIndex: 7,
          stepLabel: 'All tools',
          screenshot: orderedWorkspaces[7].screenshot,
          screenshotAlt: orderedWorkspaces[7].screenshotAlt,
          focalOrigin: '52% 28%',
          focalScale: 1.17
        }
      ]
    }
  ];

  const initialConstrained = isConstrainedNetwork();

  // Manual-only preview theme: defaults to Light and never switches on scroll or rotation.
  let dark = $state(false);
  let reduced = $state(false);
  let constrainedNetwork = $state(initialConstrained);
  let userPaused = $state(initialConstrained);
  let pageHidden = $state(false);
  let lightboxOpen = $state(false);
  let lightboxIndex = $state(0);

  let enterList = $state<number[]>(SCENES.map(() => 1));
  let driftList = $state<number[]>(SCENES.map(() => 0));
  const rowNodes: Array<HTMLElement | undefined> = SCENES.map(() => undefined);

  let lightboxWorkspaces = $derived(
    orderedWorkspaces.map((item) => ({
      ...item,
      screenshot: dark ? item.screenshot.replace('.webp', '-dark.webp') : item.screenshot
    }))
  );

  function setPreviewTheme(night: boolean) {
    dark = night;
  }

  function togglePause() {
    if (reduced) return;
    userPaused = !userPaused;
  }

  function openLightboxAt(index: number) {
    lightboxIndex = index;
    lightboxOpen = true;
  }

  function registerRow(index: number, el: HTMLElement | undefined) {
    rowNodes[index] = el;
  }

  onMount(() => {
    pageHidden = document.hidden;
    const onVisibility = () => {
      pageHidden = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibility);

    const stopReduced = observeReducedMotion((isReduced) => {
      reduced = isReduced;
      if (isReduced) {
        enterList = SCENES.map(() => 1);
        driftList = SCENES.map(() => 0);
      }
    });

    const stopConstrained = observeConstrainedNetwork((isConstrained) => {
      const changed = isConstrained !== constrainedNetwork;
      constrainedNetwork = isConstrained;
      if (isConstrained && changed) {
        userPaused = true;
      }
    });

    let rafId = 0;

    // Smooth reversible scroll depth per scene without sticky pinning.
    const updateScroll = () => {
      rafId = 0;
      if (reduced) return;

      const vh = window.innerHeight || 1;
      const enterStart = vh * 0.95;
      const enterEnd = vh * 0.42;
      const enterSpan = Math.max(1, enterStart - enterEnd);

      let enterChanged = false;
      let driftChanged = false;
      const nextEnter = enterList.slice();
      const nextDrift = driftList.slice();

      for (let i = 0; i < rowNodes.length; i += 1) {
        const node = rowNodes[i];
        if (!node) continue;
        const rect = node.getBoundingClientRect();

        const rawEnter = (enterStart - rect.top) / enterSpan;
        const clampedEnter = Math.max(0, Math.min(1, rawEnter));
        const easedEnter = 1 - Math.pow(1 - clampedEnter, 2);

        const centerY = rect.top + rect.height * 0.5;
        const rawDrift = (vh * 0.5 - centerY) / Math.max(1, vh * 0.72);
        const clampedDrift = Math.max(-1, Math.min(1, rawDrift));

        if (Math.abs(easedEnter - nextEnter[i]) > 0.002) {
          nextEnter[i] = easedEnter;
          enterChanged = true;
        }
        if (Math.abs(clampedDrift - nextDrift[i]) > 0.002) {
          nextDrift[i] = clampedDrift;
          driftChanged = true;
        }
      }

      if (enterChanged) enterList = nextEnter;
      if (driftChanged) driftList = nextDrift;
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateScroll);
    };

    updateScroll();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      stopReduced();
      stopConstrained();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  });
</script>

<section id="features" class="showcase" aria-label="Inside Buyhatke">
  <div class="showcase-inner">
    <header class="showcase-header">
      <div class="header-copy">
        <h2>Inside Buyhatke.</h2>
        <p>Price history, travel, deals and local comparisons in one desktop app.</p>
      </div>

      <div class="controls-row">
        <div class="theme-switch" role="group" aria-label="App preview theme">
          <button
            type="button"
            class={['theme-option', !dark && 'is-active']}
            aria-pressed={!dark}
            onclick={() => setPreviewTheme(false)}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="4" />
              <path
                d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32 1.41-1.41"
              />
            </svg>
            <span>Light</span>
          </button>

          <button
            type="button"
            class={['theme-option', dark && 'is-active']}
            aria-pressed={dark}
            onclick={() => setPreviewTheme(true)}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
            </svg>
            <span>Dark</span>
          </button>
        </div>

        <button
          type="button"
          class={['pause-btn', (userPaused || reduced) && 'is-paused']}
          aria-pressed={userPaused || reduced}
          aria-label={reduced
            ? 'Scene demos paused for reduced motion'
            : userPaused
              ? 'Resume scene demos'
              : 'Pause scene demos'}
          title={reduced
            ? 'Scene demos paused'
            : userPaused
              ? 'Resume scene demos'
              : 'Pause scene demos'}
          disabled={reduced}
          onclick={togglePause}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            {#if userPaused || reduced}
              <path
                d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z"
              />
            {:else}
              <rect x="6" y="4" width="4" height="16" rx="1.2" />
              <rect x="14" y="4" width="4" height="16" rx="1.2" />
            {/if}
          </svg>
        </button>
      </div>
    </header>

    <div class="scene-stack">
      {#each SCENES as scene, i (scene.id)}
        <EditorialScene
          {scene}
          {dark}
          paused={userPaused}
          {reduced}
          {lightboxOpen}
          {pageHidden}
          {constrainedNetwork}
          enterProgress={enterList[i] ?? 1}
          driftProgress={driftList[i] ?? 0}
          onOpenLightbox={openLightboxAt}
          onRegisterRow={(el) => registerRow(i, el)}
        />
      {/each}
    </div>
  </div>
</section>

<ScreenshotLightbox
  open={lightboxOpen}
  workspaces={lightboxWorkspaces}
  activeIndex={lightboxIndex}
  onSelect={(index) => {
    lightboxIndex = index;
  }}
  onClose={() => {
    lightboxOpen = false;
  }}
/>

<style>
  .showcase {
    position: relative;
    padding: clamp(56px, 6.5vw, 96px) 0 clamp(64px, 7.5vw, 112px);
    scroll-margin-top: var(--nav-height);
    overflow-x: clip;
  }

  .showcase-inner {
    width: min(94vw, 1240px);
    margin-inline: auto;
  }

  .showcase-header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 20px 28px;
    flex-wrap: wrap;
    margin-bottom: clamp(44px, 5.5vw, 76px);
  }

  .header-copy {
    min-width: 0;
  }

  .header-copy h2 {
    margin: 0 0 8px;
    color: #090b12;
    font-size: clamp(28px, 3vw, 42px);
    font-weight: 520;
    line-height: 1.08;
    letter-spacing: -0.042em;
  }

  .header-copy p {
    margin: 0;
    color: #464c66;
    font-size: clamp(15px, 1.1vw, 16.5px);
    line-height: 1.5;
    max-width: 52ch;
  }

  .controls-row {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  button {
    padding: 0;
    border: none;
    color: inherit;
    background: none;
    cursor: pointer;
    font: inherit;
  }

  .theme-switch {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border-radius: 9999px;
    background: rgb(16 20 35 / 0.06);
    border: 1px solid rgb(16 20 35 / 0.1);
  }

  .theme-option {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 32px;
    padding: 0 12px;
    border-radius: 9999px;
    font-size: 12.5px;
    font-weight: 560;
    letter-spacing: -0.01em;
    color: rgb(16 20 35 / 0.68);
    transition:
      background-color 200ms var(--ease-out),
      color 200ms var(--ease-out),
      box-shadow 200ms var(--ease-out);
  }

  .theme-option:hover {
    color: #090b12;
  }

  .theme-option.is-active {
    background: #ffffff;
    color: #090b12;
    font-weight: 620;
    box-shadow:
      0 1px 3px rgb(16 20 35 / 0.14),
      0 0 0 1px rgb(16 20 35 / 0.05);
  }

  .pause-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    border-radius: 9999px;
    background: rgb(16 20 35 / 0.06);
    border: 1px solid rgb(16 20 35 / 0.1);
    color: rgb(16 20 35 / 0.78);
    transition:
      background-color 200ms var(--ease-out),
      border-color 200ms var(--ease-out),
      color 200ms var(--ease-out),
      box-shadow 200ms var(--ease-out);
  }

  .pause-btn:hover:not(:disabled) {
    background: #ffffff;
    color: #090b12;
    box-shadow: 0 1px 3px rgb(16 20 35 / 0.1);
  }

  .pause-btn.is-paused {
    background: #ffffff;
    color: #090b12;
    box-shadow:
      0 1px 3px rgb(16 20 35 / 0.12),
      0 0 0 1px rgb(16 20 35 / 0.05);
  }

  .pause-btn:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .scene-stack {
    display: flex;
    flex-direction: column;
    gap: clamp(64px, 8.5vw, 118px);
  }

  @media (max-width: 900px) {
    .showcase {
      padding: 44px 0 56px;
    }

    .showcase-inner {
      width: min(92vw, 680px);
    }

    .showcase-header {
      align-items: flex-start;
      margin-bottom: 36px;
      gap: 16px;
    }

    .header-copy h2 {
      font-size: clamp(26px, 6.8vw, 34px);
    }

    .scene-stack {
      gap: 56px;
    }
  }

  @media (max-width: 380px) {
    .theme-option {
      height: 32px;
      padding: 0 10px;
      font-size: 12px;
    }

    .pause-btn {
      width: 36px;
      height: 36px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .theme-option,
    .pause-btn {
      transition: none;
    }
  }
</style>
