<script lang="ts">
  import { onMount } from 'svelte';

  export interface SceneFrame {
    workspaceIndex: number;
    stepLabel: string;
    screenshot: string;
    screenshotAlt: string;
    focalOrigin: string;
    focalScale: number;
  }

  export interface EditorialSceneConfig {
    id: string;
    eyebrow: string;
    headline: string;
    body: string;
    tint: string;
    tintSoft: string;
    align: 'media-left' | 'media-right';
    wipe: 'up' | 'left' | 'right';
    frames: readonly [SceneFrame, SceneFrame];
  }

  interface Props {
    scene: EditorialSceneConfig;
    dark: boolean;
    paused: boolean;
    reduced: boolean;
    lightboxOpen: boolean;
    pageHidden: boolean;
    constrainedNetwork: boolean;
    enterProgress: number;
    driftProgress: number;
    onOpenLightbox: (workspaceIndex: number) => void;
    onRegisterRow: (el: HTMLElement | undefined) => void;
  }

  // Beat durations (ms): crisp full overview -> gentle detail focus -> clean transition.
  const FULL_HOLD_MS = 1450;
  const FOCUS_HOLD_MS = 2150;
  const SETTLE_MS = 550;
  const STEP_TOTAL_MS = FULL_HOLD_MS + FOCUS_HOLD_MS + SETTLE_MS;

  let {
    scene,
    dark,
    paused,
    reduced,
    lightboxOpen,
    pageHidden,
    constrainedNetwork,
    enterProgress,
    driftProgress,
    onOpenLightbox,
    onRegisterRow
  }: Props = $props();

  let rowEl: HTMLElement | undefined = $state();
  let inView = $state(false);
  let nearView = $state(false);
  let revealed = $state(false);
  let activeStep = $state<0 | 1>(0);
  let isFocused = $state(false);
  let isHovering = $state(false);
  let stepProgress = $state(0);

  let elapsedInStep = 0;
  let warmSet = new Set<string>();

  function resolveUrl(base: string, isDark: boolean): string {
    return isDark ? base.replace('.webp', '-dark.webp') : base;
  }

  let frameAUrl = $derived(resolveUrl(scene.frames[0].screenshot, dark));
  let frameBUrl = $derived(resolveUrl(scene.frames[1].screenshot, dark));
  let activeFrame = $derived(scene.frames[activeStep]);
  let shouldLoadFrameB = $derived(
    activeStep === 1 || (nearView && (!constrainedNetwork || !paused))
  );

  let canAnimate = $derived(
    inView && !paused && !reduced && !lightboxOpen && !pageHidden
  );

  // Subtle focal close-up activates during middle beat and relaxes cleanly on pause/hover/reduced.
  let focalActiveA = $derived(
    canAnimate && activeStep === 0 && isFocused && !isHovering
  );
  let focalActiveB = $derived(
    canAnimate && activeStep === 1 && isFocused && !isHovering
  );

  function warmUrl(url: string) {
    if (constrainedNetwork || typeof window === 'undefined' || warmSet.has(url)) return;
    warmSet.add(url);
    const img = new Image();
    img.src = url;
    img.decode().catch(() => {});
  }

  function selectStep(next: 0 | 1) {
    activeStep = next;
    elapsedInStep = 0;
    isFocused = false;
    stepProgress = 0;
    if (next === 1) {
      nearView = true;
    }
  }

  function handleStageKeydown(event: KeyboardEvent) {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      selectStep(activeStep === 0 ? 1 : 0);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      selectStep(activeStep === 0 ? 1 : 0);
    }
  }

  $effect(() => {
    onRegisterRow(rowEl);
    return () => onRegisterRow(undefined);
  });

  $effect(() => {
    if (reduced || enterProgress >= 0.22 || inView) {
      revealed = true;
    }
  });

  $effect(() => {
    if (nearView && !constrainedNetwork) {
      warmUrl(frameAUrl);
      warmUrl(frameBUrl);
    }
  });

  // Independent per-scene mini-demo loop; stops completely offscreen, on pause, or reduced motion.
  $effect(() => {
    if (!canAnimate) {
      isFocused = false;
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(Math.max(0, now - lastTime), 100);
      lastTime = now;
      elapsedInStep += dt;

      if (elapsedInStep >= STEP_TOTAL_MS) {
        elapsedInStep = 0;
        activeStep = activeStep === 0 ? 1 : 0;
        isFocused = false;
        stepProgress = 0;
      } else {
        isFocused =
          elapsedInStep >= FULL_HOLD_MS &&
          elapsedInStep < FULL_HOLD_MS + FOCUS_HOLD_MS;
        stepProgress = Math.min(1, elapsedInStep / STEP_TOTAL_MS);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  });

  onMount(() => {
    if (!rowEl || typeof IntersectionObserver === 'undefined') {
      inView = true;
      nearView = true;
      revealed = true;
      return;
    }

    const nearObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          nearView = true;
          nearObserver.disconnect();
        }
      },
      { rootMargin: constrainedNetwork ? '40px 0px' : '280px 0px' }
    );
    nearObserver.observe(rowEl);

    const viewObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const visible = entry.isIntersecting && entry.intersectionRatio >= 0.2;
        if (visible && !inView) {
          nearView = true;
          revealed = true;
          elapsedInStep = 0;
          stepProgress = 0;
          isFocused = false;
        }
        inView = visible;
      },
      { threshold: [0, 0.2, 0.5] }
    );
    viewObserver.observe(rowEl);

    return () => {
      nearObserver.disconnect();
      viewObserver.disconnect();
    };
  });

  let rowStyle = $derived(
    `--tint: ${scene.tint}; --tint-soft: ${scene.tintSoft}; --enter: ${(reduced ? 1 : enterProgress).toFixed(4)}; --drift: ${(reduced ? 0 : driftProgress).toFixed(4)};`
  );
</script>

<article
  bind:this={rowEl}
  class={[
    'scene-row',
    scene.align,
    `wipe-${scene.wipe}`,
    revealed && 'is-revealed',
    dark && 'is-dark-preview'
  ]}
  style={rowStyle}
>
  <div class="scene-copy">
    <p class="scene-eyebrow">{scene.eyebrow}</p>
    <h3 class="scene-headline">{scene.headline}</h3>
    <p class="scene-body">{scene.body}</p>

    <div class="scene-cue" role="group" aria-label={`${scene.eyebrow} views`}>
      {#each scene.frames as frame, idx (frame.stepLabel)}
        <button
          type="button"
          class={['cue-step', activeStep === idx && 'is-active']}
          aria-pressed={activeStep === idx}
          onclick={() => selectStep(idx as 0 | 1)}
        >
          <span class="cue-label">{frame.stepLabel}</span>
          <span class="cue-bar" aria-hidden="true">
            <span
              class="cue-bar-fill"
              style:transform={activeStep === idx
                ? `scaleX(${(canAnimate ? Math.max(0.06, stepProgress) : 1).toFixed(4)})`
                : 'scaleX(0)'}
            ></span>
          </span>
        </button>
      {/each}
    </div>
  </div>

  <div class="scene-media">
    <div class="scene-light-plane" aria-hidden="true"></div>
    <div class="scene-stage-shell">
      <button
        type="button"
        class="scene-stage"
        aria-label={`Inspect ${activeFrame.stepLabel} screenshot`}
        onpointerenter={() => {
          isHovering = true;
          nearView = true;
        }}
        onpointerleave={() => {
          isHovering = false;
        }}
        onclick={() => onOpenLightbox(activeFrame.workspaceIndex)}
        onkeydown={handleStageKeydown}
      >
        <div class={['frame-layer', 'frame-a', activeStep === 1 && 'is-under']}>
          {#if nearView}
            <img
              class="frame-img"
              src={frameAUrl}
              alt={scene.frames[0].screenshotAlt}
              width="2944"
              height="1840"
              loading="lazy"
              decoding="async"
              draggable="false"
              style:transform-origin={scene.frames[0].focalOrigin}
              style:transform={focalActiveA
                ? `scale(${scene.frames[0].focalScale})`
                : 'scale(1)'}
            />
          {/if}
        </div>

        <div class={['frame-layer', 'frame-b', activeStep === 1 && 'is-shown']}>
          {#if shouldLoadFrameB}
            <img
              class="frame-img"
              src={frameBUrl}
              alt={scene.frames[1].screenshotAlt}
              width="2944"
              height="1840"
              loading="lazy"
              decoding="async"
              draggable="false"
              style:transform-origin={scene.frames[1].focalOrigin}
              style:transform={focalActiveB
                ? `scale(${scene.frames[1].focalScale})`
                : 'scale(1)'}
            />
          {/if}
        </div>
      </button>
    </div>
  </div>
</article>

<style>
  .scene-row {
    --enter: 1;
    --drift: 0;
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1.62fr) minmax(260px, 0.72fr);
    grid-template-areas: 'media copy';
    align-items: center;
    gap: clamp(24px, 3.6vw, 56px);
  }

  .scene-row.media-right {
    grid-template-columns: minmax(260px, 0.72fr) minmax(0, 1.62fr);
    grid-template-areas: 'copy media';
  }

  .scene-copy {
    grid-area: copy;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
  }

  .scene-eyebrow {
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
    color: #464c6b;
    margin: 0 0 12px;
  }

  .scene-headline {
    color: #090b12;
    font-size: clamp(26px, 2.55vw, 38px);
    font-weight: 520;
    line-height: 1.1;
    letter-spacing: -0.04em;
    margin: 0 0 14px;
    text-wrap: balance;
  }

  .scene-body {
    font-size: 15.5px;
    line-height: 1.58;
    color: #3f455c;
    max-width: 34ch;
    margin: 0;
  }

  .scene-cue {
    margin-top: 22px;
    display: inline-flex;
    align-items: center;
    gap: 18px;
  }

  .cue-step {
    position: relative;
    display: inline-flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: 6px 0 4px;
    min-height: 36px;
    border: 0;
    background: none;
    color: #6b728e;
    font: inherit;
    font-size: 13px;
    font-weight: 520;
    letter-spacing: -0.01em;
    cursor: pointer;
    transition: color 220ms var(--ease-out);
  }

  .cue-step:hover {
    color: #101423;
  }

  .cue-step.is-active {
    color: #090b12;
    font-weight: 600;
  }

  .cue-bar {
    display: block;
    width: 100%;
    height: 1.5px;
    border-radius: 9999px;
    background: rgb(16 20 35 / 0.12);
    overflow: hidden;
  }

  .cue-bar-fill {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: inherit;
    background: #101423;
    transform-origin: left center;
    will-change: transform;
  }

  .scene-media {
    grid-area: media;
    position: relative;
    min-width: 0;
    perspective: 1400px;
  }

  /* Travelling feature-specific light plane behind the app capture */
  .scene-light-plane {
    position: absolute;
    inset: -11% -6%;
    border-radius: 36px;
    pointer-events: none;
    z-index: 0;
    background:
      radial-gradient(62% 58% at 32% 46%, var(--tint), transparent 72%),
      radial-gradient(54% 52% at 72% 56%, var(--tint-soft), transparent 74%);
    opacity: calc(0.46 + var(--enter) * 0.34);
    transform: translate3d(calc(var(--drift) * 18px), calc(var(--drift) * -22px), 0)
      scale(calc(0.96 + var(--enter) * 0.04));
    will-change: transform, opacity;
  }

  /* Slight entry perspective settles early to dead-flat front-on legibility */
  .scene-stage-shell {
    position: relative;
    z-index: 1;
    transform-origin: center 70%;
    transform: translate3d(0, calc((1 - var(--enter)) * 22px), 0)
      rotateX(calc((1 - var(--enter)) * 4.2deg))
      scale(calc(0.976 + var(--enter) * 0.024));
    opacity: calc(0.62 + var(--enter) * 0.38);
    will-change: transform, opacity;
  }

  .scene-stage {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 16 / 10;
    padding: 0;
    border: 0;
    border-radius: 16px;
    overflow: hidden;
    cursor: zoom-in;
    background: #e9edf8;
    box-shadow:
      0 2px 6px rgb(16 20 44 / 0.05),
      0 26px 56px -22px rgb(26 34 86 / 0.24),
      0 0 0 1px rgb(16 20 35 / 0.08);
    transition:
      box-shadow 360ms var(--ease-out),
      background-color 360ms var(--ease-out);
  }

  .scene-stage:hover {
    box-shadow:
      0 4px 10px rgb(16 20 44 / 0.06),
      0 30px 64px -20px rgb(26 34 86 / 0.28),
      0 0 0 1px rgb(16 20 35 / 0.14);
  }

  .is-dark-preview .scene-stage {
    background: #14192c;
    box-shadow:
      0 4px 10px rgb(8 10 24 / 0.12),
      0 28px 60px -20px rgb(12 16 40 / 0.36),
      0 0 0 1px rgb(16 20 35 / 0.18);
  }

  .frame-layer {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: inherit;
    pointer-events: none;
  }

  .frame-a {
    z-index: 1;
    transition:
      transform 640ms cubic-bezier(0.22, 1, 0.36, 1),
      filter 640ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .frame-a.is-under {
    transform: scale(0.985);
    filter: brightness(0.97);
  }

  /* Directional clip-path mask revealing second capture cleanly */
  .frame-b {
    z-index: 2;
    will-change: clip-path, transform, opacity;
    transition:
      clip-path 700ms cubic-bezier(0.22, 1, 0.36, 1),
      transform 700ms cubic-bezier(0.22, 1, 0.36, 1),
      opacity 420ms var(--ease-out);
  }

  .wipe-up .frame-b {
    clip-path: inset(100% 0 0 0 round 16px);
    transform: translate3d(0, 14px, 0);
    opacity: 0.96;
  }

  .wipe-left .frame-b {
    clip-path: inset(0 0 0 100% round 16px);
    transform: translate3d(14px, 0, 0);
    opacity: 0.96;
  }

  .wipe-right .frame-b {
    clip-path: inset(0 100% 0 0 round 16px);
    transform: translate3d(-14px, 0, 0);
    opacity: 0.96;
  }

  .frame-b.is-shown {
    clip-path: inset(0 0 0 0 round 16px);
    transform: translate3d(0, 0, 0);
    opacity: 1;
  }

  .frame-img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    user-select: none;
    -webkit-user-drag: none;
    transition: transform 1150ms cubic-bezier(0.25, 0.85, 0.35, 1);
    will-change: transform;
  }

  /* Staggered copy arrival on scroll entry */
  @media (prefers-reduced-motion: no-preference) {
    .scene-eyebrow,
    .scene-headline,
    .scene-body,
    .scene-cue {
      opacity: 0;
      transform: translate3d(0, 14px, 0);
      transition:
        opacity 500ms var(--ease-calm),
        transform 540ms var(--ease-calm);
    }

    .scene-headline {
      transition-delay: 55ms;
    }

    .scene-body {
      transition-delay: 110ms;
    }

    .scene-cue {
      transition-delay: 165ms;
    }

    .scene-row.is-revealed .scene-eyebrow,
    .scene-row.is-revealed .scene-headline,
    .scene-row.is-revealed .scene-body,
    .scene-row.is-revealed .scene-cue {
      opacity: 1;
      transform: translate3d(0, 0, 0);
    }
  }

  @media (max-width: 900px) {
    .scene-row,
    .scene-row.media-right {
      grid-template-columns: 100%;
      grid-template-areas:
        'copy'
        'media';
      gap: 20px;
    }

    .scene-headline {
      font-size: clamp(24px, 6.2vw, 31px);
      margin-bottom: 10px;
    }

    .scene-body {
      font-size: 15px;
      max-width: 46ch;
    }

    .scene-cue {
      margin-top: 14px;
    }

    .scene-light-plane {
      inset: -7% -3%;
      border-radius: 24px;
    }

    .scene-stage {
      border-radius: 12px;
    }

    .wipe-up .frame-b {
      clip-path: inset(100% 0 0 0 round 12px);
    }

    .wipe-left .frame-b {
      clip-path: inset(0 0 0 100% round 12px);
    }

    .wipe-right .frame-b {
      clip-path: inset(0 100% 0 0 round 12px);
    }

    .frame-b.is-shown {
      clip-path: inset(0 0 0 0 round 12px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .scene-light-plane,
    .scene-stage-shell,
    .frame-a,
    .frame-b,
    .frame-img,
    .scene-eyebrow,
    .scene-headline,
    .scene-body,
    .scene-cue {
      transform: none !important;
      filter: none !important;
      transition: none !important;
      will-change: auto;
    }

    .scene-stage-shell,
    .scene-eyebrow,
    .scene-headline,
    .scene-body,
    .scene-cue {
      opacity: 1 !important;
    }

    .scene-light-plane {
      opacity: 0.72 !important;
    }

    .frame-b {
      clip-path: none !important;
      opacity: 0 !important;
    }

    .frame-b.is-shown {
      opacity: 1 !important;
    }

    .cue-bar-fill {
      will-change: auto;
    }
  }
</style>
