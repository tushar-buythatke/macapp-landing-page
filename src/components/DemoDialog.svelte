<script lang="ts">
  import { TOUR_SCENES, type TourScene } from '../lib/content';
  import { observeReducedMotion } from '../lib/motion';
  import {
    isConstrainedNetwork,
    observeConstrainedNetwork,
    observeTourVideoSrc,
    selectTourVideoSrc
  } from '../lib/network';
  import OsIcon from './OsIcon.svelte';

  interface Props {
    open: boolean;
    warm?: boolean;
    initialTime?: number;
    initialPlaying?: boolean;
    onClose: (result?: { time: number; playing: boolean }) => void;
  }

  interface SceneArt {
    headline: string;
    story: string;
    focusX: string;
    focusScale: number;
    focusOriginY: string;
  }

  // Chapter-specific portrait focus coordinates measured from the 1440x900 tour frames.
  const SCENE_ART: Record<TourScene['id'], SceneArt> = {
    home: {
      headline: 'Shop top Indian stores',
      story: 'Price history, coupons, and bank offers ride along as you browse.',
      focusX: '43.7%',
      focusScale: 1.071,
      focusOriginY: '10%'
    },
    deals: {
      headline: 'Real drops, not sale hype',
      story: 'Listings are checked against past prices across major stores.',
      focusX: '43.7%',
      focusScale: 1.271,
      focusOriginY: '9.4%'
    },
    tools: {
      headline: 'Compare everyday essentials',
      story: 'Check groceries, meals, rides, hotels, and medicine side by side.',
      focusX: '43.5%',
      focusScale: 1,
      focusOriginY: '0%'
    },
    gifts: {
      headline: 'Save extra with gift cards',
      story: 'Discounted vouchers for Flipkart, Swiggy, Amazon Pay, and Croma.',
      focusX: '53.7%',
      focusScale: 1.187,
      focusOriginY: '9.9%'
    },
    flights: {
      headline: 'Catch a cheaper travel date',
      story: 'Compare fares across nearby days and set target price alerts.',
      focusX: '95.2%',
      focusScale: 1,
      focusOriginY: '0%'
    }
  };

  let { open, warm = false, initialTime = 0, initialPlaying = true, onClose }: Props = $props();

  const initialReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const initialConstrained = isConstrainedNetwork();

  let dialogEl: HTMLDialogElement | undefined = $state();
  let videoEl: HTMLVideoElement | undefined = $state();
  let chapterBarEl: HTMLElement | undefined = $state();

  let reducedMotion = $state(initialReduced);
  let constrainedNetwork = $state(initialConstrained);
  let videoSrc = $state(selectTourVideoSrc());
  let hasActivated = $state(false);
  let videoError = $state(false);
  let isPlaying = $state(false);
  let dialogWantsPlay = $state(false);
  let isScrubbing = $state(false);
  let isClosing = $state(false);
  let videoReady = $state(false);
  let currentTime = $state(0);
  let duration = $state(16.67);

  let pendingSeek: number | null = null;
  let previousFocus: HTMLElement | null = null;
  let suppressNextClick = false;
  let closeTimer = 0;
  let lastVideoSrc = '';

  let videoAttached = $derived(open || (!constrainedNetwork && warm) || hasActivated);
  let showOpeningPoster = $derived(!videoReady && currentTime < 0.35);

  let activeSceneIndex = $derived.by(() => {
    let idx = 0;
    for (let i = 0; i < TOUR_SCENES.length; i += 1) {
      if (currentTime >= TOUR_SCENES[i].time - 0.015) {
        idx = i;
      }
    }
    return idx;
  });

  let chapterStates = $derived.by(() => {
    const lastStart = TOUR_SCENES[TOUR_SCENES.length - 1].time;
    const safeDuration = duration > lastStart + 0.1 ? duration : lastStart + 3.33;

    return TOUR_SCENES.map((scene, index) => {
      const start = scene.time;
      const end = index < TOUR_SCENES.length - 1 ? TOUR_SCENES[index + 1].time : safeDuration;
      const span = Math.max(0.01, end - start);
      const isActive = index === activeSceneIndex;
      const isComplete = index < activeSceneIndex;
      const fill = isComplete
        ? 1
        : isActive
          ? Math.max(0, Math.min(1, (currentTime - start) / span))
          : 0;

      const art = SCENE_ART[scene.id];
      return {
        ...scene,
        index,
        start,
        end,
        isActive,
        isComplete,
        fill,
        headline: art.headline,
        story: art.story,
        focusStyle: `--fx: ${art.focusX}; --fs: ${art.focusScale}; --foy: ${art.focusOriginY};`
      };
    });
  });

  let activeChapter = $derived(chapterStates[activeSceneIndex] ?? chapterStates[0]);

  $effect(() => {
    return observeReducedMotion((isReduced) => {
      const changed = isReduced !== reducedMotion;
      reducedMotion = isReduced;
      if (isReduced && changed) {
        dialogWantsPlay = false;
        if (videoEl && !videoEl.paused) {
          videoEl.pause();
        }
      }
    });
  });

  $effect(() => {
    return observeConstrainedNetwork((isConstrained) => {
      constrainedNetwork = isConstrained;
    });
  });

  $effect(() => {
    return observeTourVideoSrc((nextSrc) => {
      videoSrc = nextSrc;
    });
  });

  $effect(() => {
    if ((open || (!constrainedNetwork && warm)) && !hasActivated) {
      hasActivated = true;
    }
  });

  $effect(() => {
    const nextSrc = videoAttached ? videoSrc : '';
    if (nextSrc && lastVideoSrc && nextSrc !== lastVideoSrc) {
      videoReady = false;
      pendingSeek = videoEl && Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : currentTime;
    }
    if (nextSrc) {
      lastVideoSrc = nextSrc;
    }
  });

  $effect(() => {
    const dialog = dialogEl;
    if (!dialog) return;

    if (open && !dialog.open) {
      if (closeTimer) {
        window.clearTimeout(closeTimer);
        closeTimer = 0;
      }
      isClosing = false;
      previousFocus =
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== document.body &&
        document.activeElement !== document.documentElement
          ? document.activeElement
          : null;
      videoError = false;
      isScrubbing = false;
      currentTime = initialTime;
      dialogWantsPlay = initialPlaying;
      dialog.showModal();
      dialog.focus({ preventScroll: true });

      const video = videoEl;
      if (video) {
        if (video.readyState >= 1) {
          pendingSeek = null;
          if (video.readyState >= 2) {
            videoReady = true;
          }
          const mediaDuration =
            Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 16.67;
          duration = mediaDuration;
          const clampedStart = Math.max(
            0,
            Math.min(Math.max(0, mediaDuration - 0.04), initialTime)
          );
          currentTime = clampedStart;
          if (Math.abs(video.currentTime - clampedStart) > 0.05) {
            video.currentTime = clampedStart;
          }
          if (dialogWantsPlay) {
            video.play().catch(() => {});
          }
        } else {
          pendingSeek = initialTime;
          video.load();
          if (dialogWantsPlay) {
            video.play().catch(() => {});
          }
        }
      }
    } else if (!open && dialog.open && !isClosing) {
      finishCloseImmediate();
    }
  });

  // Smooth 60fps chapter progress fill while video plays.
  $effect(() => {
    if (
      !open ||
      isClosing ||
      !isPlaying ||
      isScrubbing ||
      videoError ||
      reducedMotion ||
      typeof window === 'undefined'
    ) {
      return;
    }

    let rafId = 0;
    const syncTime = () => {
      if (videoEl && !videoEl.paused && !isScrubbing) {
        currentTime = videoEl.currentTime;
      }
      rafId = window.requestAnimationFrame(syncTime);
    };

    rafId = window.requestAnimationFrame(syncTime);
    return () => window.cancelAnimationFrame(rafId);
  });

  // Tactile horizontal pointer drag across chapter segments scrubs smoothly.
  $effect(() => {
    const bar = chapterBarEl;
    if (!bar || typeof window === 'undefined') return;

    let activePointerId: number | null = null;
    let dragStartX = 0;
    let didDrag = false;
    let wasPlayingBeforeDrag = false;

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      activePointerId = event.pointerId;
      dragStartX = event.clientX;
      didDrag = false;
      wasPlayingBeforeDrag = videoEl ? !videoEl.paused : false;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (activePointerId !== event.pointerId) return;

      if (!didDrag) {
        if (Math.abs(event.clientX - dragStartX) < 5) return;
        didDrag = true;
        isScrubbing = true;
        suppressNextClick = true;
        try {
          bar.setPointerCapture(event.pointerId);
        } catch {
          // Optional capture on synthetic events.
        }
        if (videoEl && !videoEl.paused) {
          videoEl.pause();
        }
      }

      scrubToTime(timeFromClientX(bar, event.clientX));
    };

    const finishPointer = (event: PointerEvent, applyFinalSeek: boolean) => {
      if (activePointerId !== event.pointerId) return;
      activePointerId = null;

      try {
        if (bar.hasPointerCapture(event.pointerId)) {
          bar.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Already released.
      }

      if (!didDrag) return;
      didDrag = false;

      if (applyFinalSeek) {
        scrubToTime(timeFromClientX(bar, event.clientX));
      }

      isScrubbing = false;
      if (wasPlayingBeforeDrag && open && !isClosing && !videoError && videoEl) {
        videoEl.play().catch(() => {});
      }

      window.setTimeout(() => {
        suppressNextClick = false;
      }, 0);
    };

    const onPointerUp = (event: PointerEvent) => finishPointer(event, true);
    const onPointerCancel = (event: PointerEvent) => finishPointer(event, false);

    bar.addEventListener('pointerdown', onPointerDown);
    bar.addEventListener('pointermove', onPointerMove);
    bar.addEventListener('pointerup', onPointerUp);
    bar.addEventListener('pointercancel', onPointerCancel);

    return () => {
      bar.removeEventListener('pointerdown', onPointerDown);
      bar.removeEventListener('pointermove', onPointerMove);
      bar.removeEventListener('pointerup', onPointerUp);
      bar.removeEventListener('pointercancel', onPointerCancel);
    };
  });

  $effect(() => {
    const dialog = dialogEl;
    if (!open || !dialog) return;

    const handleKeydown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key >= '1' && event.key <= '5') {
        const idx = Number(event.key) - 1;
        if (idx >= 0 && idx < TOUR_SCENES.length) {
          event.preventDefault();
          seekToScene(TOUR_SCENES[idx].time, dialogWantsPlay);
        }
        return;
      }

      if (event.key === ' ' && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        togglePlayback();
      }
    };

    dialog.addEventListener('keydown', handleKeydown);
    return () => dialog.removeEventListener('keydown', handleKeydown);
  });

  function formatTime(seconds: number): string {
    const safe = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  function clampVideoTime(time: number): number {
    const maxTime = Math.max(0, duration - 0.04);
    return Math.max(0, Math.min(maxTime, time));
  }

  function timeFromClientX(bar: HTMLElement, clientX: number): number {
    const buttons = bar.querySelectorAll<HTMLButtonElement>('[data-chapter-index]');
    const segments = chapterStates;
    if (!buttons.length || buttons.length !== segments.length) {
      const rect = bar.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      return clampVideoTime(ratio * duration);
    }

    const firstRect = buttons[0].getBoundingClientRect();
    const lastRect = buttons[buttons.length - 1].getBoundingClientRect();
    if (clientX <= firstRect.left) return segments[0].start;
    if (clientX >= lastRect.right) return clampVideoTime(duration);

    for (let i = 0; i < buttons.length; i += 1) {
      const rect = buttons[i].getBoundingClientRect();
      if (clientX <= rect.right) {
        if (clientX < rect.left) {
          return segments[i].start;
        }
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
        return clampVideoTime(segments[i].start + ratio * (segments[i].end - segments[i].start));
      }
    }

    return clampVideoTime(duration);
  }

  function scrubToTime(time: number) {
    const clamped = clampVideoTime(time);
    currentTime = clamped;
    if (videoEl && videoEl.readyState >= 1) {
      videoEl.currentTime = clamped;
    }
  }

  function togglePlayback() {
    const video = videoEl;
    if (!video || videoError) return;

    if (video.paused) {
      dialogWantsPlay = true;
      video.play().catch(() => {});
    } else {
      dialogWantsPlay = false;
      video.pause();
    }
  }

  function seekToScene(time: number, resume = true) {
    const video = videoEl;
    const clamped = clampVideoTime(time);
    currentTime = clamped;
    dialogWantsPlay = resume;
    if (!video) return;

    if (video.readyState >= 1) {
      pendingSeek = null;
      video.currentTime = clamped;
      if (resume) {
        video.play().catch(() => {});
      }
    } else {
      pendingSeek = clamped;
      video.load();
      if (resume) {
        video.play().catch(() => {});
      }
    }
  }

  function handleChapterClick(startTime: number) {
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }
    seekToScene(startTime, dialogWantsPlay);
  }

  function handleChapterKeydown(event: KeyboardEvent, index: number) {
    const bar = chapterBarEl;
    if (!bar) return;

    if (event.shiftKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      seekToScene(currentTime + delta, dialogWantsPlay);
      return;
    }

    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      const nextIndex = Math.max(0, Math.min(chapterStates.length - 1, index + delta));
      const buttons = bar.querySelectorAll<HTMLButtonElement>('[data-chapter-index]');
      if (nextIndex !== index) {
        buttons[nextIndex]?.focus();
        seekToScene(chapterStates[nextIndex].start, dialogWantsPlay);
      } else {
        seekToScene(currentTime + delta, dialogWantsPlay);
      }
      return;
    }

    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const targetIndex = event.key === 'Home' ? 0 : chapterStates.length - 1;
      const buttons = bar.querySelectorAll<HTMLButtonElement>('[data-chapter-index]');
      buttons[targetIndex]?.focus();
      seekToScene(chapterStates[targetIndex].start, dialogWantsPlay);
    }
  }

  function handleLoadedMetadata() {
    const video = videoEl;
    if (!video) return;

    if (Number.isFinite(video.duration) && video.duration > 0) {
      duration = video.duration;
    }
    if (!open || isClosing) return;

    const target = clampVideoTime(pendingSeek ?? currentTime);
    pendingSeek = null;
    if (Math.abs(video.currentTime - target) > 0.05) {
      video.currentTime = target;
    }
    currentTime = target;
    if (dialogWantsPlay) {
      video.play().catch(() => {});
    }
  }

  function requestClose() {
    const dialog = dialogEl;
    if (!dialog || !dialog.open || isClosing) return;

    const exitTime = videoEl && Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : currentTime;
    const exitPlaying = dialogWantsPlay;
    currentTime = exitTime;
    isScrubbing = false;
    if (videoEl) {
      videoEl.pause();
    }

    if (reducedMotion) {
      finishCloseImmediate(exitTime, exitPlaying);
      return;
    }

    isClosing = true;
    closeTimer = window.setTimeout(() => {
      closeTimer = 0;
      finishCloseImmediate(exitTime, exitPlaying);
    }, 180);
  }

  function finishCloseImmediate(exitTime?: number, exitPlaying?: boolean) {
    const dialog = dialogEl;
    const finalTime =
      exitTime ?? (videoEl && Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : currentTime);
    const finalPlaying = exitPlaying ?? dialogWantsPlay;

    isClosing = false;
    isScrubbing = false;
    isPlaying = false;
    pendingSeek = null;
    if (videoEl) {
      videoEl.pause();
    }
    if (dialog?.open) {
      dialog.close();
    }
    if (open) {
      onClose({ time: finalTime, playing: finalPlaying });
    }
    if (previousFocus && document.contains(previousFocus)) {
      previousFocus.focus({ preventScroll: true });
    }
    previousFocus = null;
  }

  function handleDialogCancel(event: Event) {
    event.preventDefault();
    requestClose();
  }

  function handleDialogClose() {
    if (closeTimer) {
      window.clearTimeout(closeTimer);
      closeTimer = 0;
    }
    const finalTime = videoEl && Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : currentTime;
    const finalPlaying = dialogWantsPlay;
    isClosing = false;
    isScrubbing = false;
    isPlaying = false;
    pendingSeek = null;
    if (videoEl) {
      videoEl.pause();
    }
    if (open) {
      onClose({ time: finalTime, playing: finalPlaying });
    }
    if (previousFocus && document.contains(previousFocus)) {
      previousFocus.focus({ preventScroll: true });
    }
    previousFocus = null;
  }

  function handleBackdropClick(event: MouseEvent) {
    if (event.target === dialogEl) {
      requestClose();
    }
  }
</script>

<dialog
  class={['demo-dialog', isClosing && 'is-closing']}
  bind:this={dialogEl}
  tabindex="-1"
  aria-label="Buyhatke desktop product tour"
  oncancel={handleDialogCancel}
  onclose={handleDialogClose}
  onclick={handleBackdropClick}
>
  <div class="dialog-shell">
    <div class="story-slot" aria-live="polite">
      {#key activeChapter.id}
        <div class="story-block">
          <span class="story-kicker">{activeChapter.label}</span>
          <h2 class="story-headline">{activeChapter.headline}</h2>
          <p class="story-line">{activeChapter.story}</p>
        </div>
      {/key}
    </div>

    <div class="video-stage">
      {#if videoError}
        <div class="video-window video-window-fallback">
          <div class="video-fallback">
            <img
              src="/media/home.webp"
              alt="Buyhatke desktop workspace preview"
              class="fallback-poster"
            />
            <p class="fallback-message">
              The tour video could not be loaded right now. Check back shortly or explore the live
              screenshots below.
            </p>
          </div>
        </div>
      {:else}
        <button
          type="button"
          class="video-window"
          style={activeChapter.focusStyle}
          aria-label={isPlaying ? 'Pause product tour' : 'Play product tour'}
          onclick={togglePlayback}
        >
          {#if showOpeningPoster}
            <img
              src="/media/home.webp"
              alt=""
              class="video-poster"
              aria-hidden="true"
            />
          {/if}
          <!-- svelte-ignore a11y_media_has_caption -->
          <video
            bind:this={videoEl}
            class={['tour-video', videoReady && 'is-ready']}
            src={videoAttached ? videoSrc : undefined}
            poster={showOpeningPoster ? '/media/home.webp' : undefined}
            muted
            loop
            playsinline
            preload={videoAttached ? 'auto' : 'none'}
            onloadedmetadata={handleLoadedMetadata}
            onloadeddata={() => {
              videoReady = true;
            }}
            oncanplay={() => {
              videoReady = true;
              if (open && !isClosing && dialogWantsPlay && !isScrubbing && videoEl?.paused) {
                videoEl.play().catch(() => {});
              }
            }}
            onplay={() => {
              isPlaying = true;
            }}
            onpause={() => {
              isPlaying = false;
            }}
            ontimeupdate={() => {
              if (videoEl && !isScrubbing) {
                currentTime = videoEl.currentTime;
              }
            }}
            onseeked={() => {
              if (videoEl) {
                currentTime = videoEl.currentTime;
              }
            }}
            onerror={() => {
              videoError = true;
            }}
          ></video>
        </button>
      {/if}
    </div>

    <div class="stage-dock">
      <button
        type="button"
        class="strip-icon-btn"
        aria-label={isPlaying ? 'Pause product tour' : 'Play product tour'}
        onclick={togglePlayback}
      >
        {#if isPlaying}
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <rect x="6" y="5" width="4.5" height="14" rx="1.2" />
            <rect x="13.5" y="5" width="4.5" height="14" rx="1.2" />
          </svg>
        {:else}
          <OsIcon name="play" size={14} />
        {/if}
      </button>

      <div
        class={['chapter-bar', isScrubbing && 'is-scrubbing']}
        role="group"
        aria-label="Product tour chapters"
        bind:this={chapterBarEl}
      >
        {#each chapterStates as chapter (chapter.id)}
          <button
            type="button"
            data-chapter-index={chapter.index}
            class={[
              'chapter-seg',
              chapter.isActive && 'is-active',
              chapter.isComplete && 'is-complete'
            ]}
            style={`--fill: ${chapter.fill.toFixed(4)};`}
            aria-pressed={chapter.isActive}
            aria-label={`Jump to ${chapter.label} chapter (${formatTime(chapter.start)})`}
            onclick={() => handleChapterClick(chapter.start)}
            onkeydown={(event) => handleChapterKeydown(event, chapter.index)}
          >
            <span class="chapter-content">
              <img
                src={chapter.icon}
                alt=""
                class="chapter-icon"
                width="17"
                height="17"
                aria-hidden="true"
              />
              <span class="chapter-label">{chapter.label}</span>
            </span>
            <span class="chapter-rail" aria-hidden="true">
              <span class="chapter-rail-fill"></span>
            </span>
          </button>
        {/each}
      </div>

      <button
        type="button"
        class="strip-icon-btn"
        aria-label="Close product tour"
        onclick={requestClose}
      >
        <OsIcon name="close" size={16} />
      </button>
    </div>
  </div>
</dialog>

<style>
  /* Frameless, borderless stage seamless with the page's sky-light canvas */
  .demo-dialog {
    width: min(1040px, calc((100dvh - 114px) * 1.6), calc(100vw - 28px));
    max-width: calc(100vw - 28px);
    height: fit-content;
    max-height: calc(100dvh - 20px);
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--ink-primary);
    box-shadow: none;
    overflow: visible;
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
    transition:
      opacity 220ms var(--ease-calm),
      transform 260ms var(--ease-calm);
  }

  @starting-style {
    .demo-dialog[open] {
      opacity: 0;
      transform: translate3d(0, 10px, 0) scale(0.985);
    }
  }

  .demo-dialog:focus,
  .demo-dialog:focus-visible {
    outline: none;
  }

  .demo-dialog.is-closing {
    opacity: 0;
    transform: translate3d(0, 6px, 0) scale(0.99);
  }

  .demo-dialog::backdrop {
    background:
      radial-gradient(70% 54% at 18% 12%, rgb(186 208 255 / 0.44), transparent 72%),
      radial-gradient(64% 52% at 86% 16%, rgb(218 202 255 / 0.36), transparent 74%),
      radial-gradient(66% 52% at 50% 94%, rgb(206 222 255 / 0.34), transparent 72%),
      #f4f7fe;
    transition: opacity 200ms var(--ease-out);
  }

  @starting-style {
    .demo-dialog[open]::backdrop {
      opacity: 0;
    }
  }

  .demo-dialog.is-closing::backdrop {
    opacity: 0;
  }

  .dialog-shell {
    display: flex;
    flex-direction: column;
    gap: 10px;
    width: 100%;
    max-height: calc(100dvh - 20px);
  }

  .story-slot {
    flex-shrink: 0;
    min-height: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    padding-inline: 8px;
  }

  .story-block {
    animation: story-in 240ms var(--ease-out) both;
  }

  .story-kicker,
  .story-headline {
    display: none;
  }

  .story-line {
    font-family: var(--font-display);
    font-size: clamp(14px, 1.2vw, 16px);
    font-weight: 500;
    line-height: 1.35;
    letter-spacing: -0.02em;
    color: #1c2238;
  }

  @keyframes story-in {
    from {
      opacity: 0;
      transform: translate3d(0, 4px, 0);
    }
    to {
      opacity: 1;
      transform: translate3d(0, 0, 0);
    }
  }

  .video-stage {
    flex: 0 1 auto;
    min-height: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  /* Single clean uncropped 16:10 app window without stacked bezels */
  .video-window {
    position: relative;
    display: block;
    width: min(100%, calc((100dvh - 114px) * 1.6));
    aspect-ratio: 16 / 10;
    padding: 0;
    border: 0;
    border-radius: 16px;
    background: #eef1fa;
    box-shadow:
      0 0 0 1px rgb(16 20 44 / 0.08),
      0 22px 54px -22px rgb(24 30 74 / 0.24);
    overflow: hidden;
    cursor: pointer;
  }

  .video-window-fallback {
    cursor: default;
  }

  .video-poster,
  .tour-video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    background: #eef1fa;
  }

  .tour-video {
    opacity: 0;
    transition: opacity 160ms var(--ease-out);
  }

  .tour-video.is-ready {
    opacity: 1;
  }

  .video-fallback {
    position: relative;
    width: 100%;
    height: 100%;
    display: grid;
    place-items: center;
    padding: 20px;
    text-align: center;
  }

  .fallback-poster {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    opacity: 0.2;
  }

  .fallback-message {
    position: relative;
    max-width: 44ch;
    font-size: var(--text-body);
    color: var(--ink-primary);
  }

  /* Single slim control strip: balanced transparent-until-hover Pause, 5 chapters, Close */
  .stage-dock {
    container-type: inline-size;
    container-name: tour-dock;
    flex-shrink: 0;
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) 44px;
    align-items: center;
    gap: 6px;
    padding: 4px;
    border-radius: 14px;
    background: rgb(255 255 255 / 0.72);
    backdrop-filter: blur(16px) saturate(1.35);
    -webkit-backdrop-filter: blur(16px) saturate(1.35);
    box-shadow: 0 0 0 1px rgb(16 20 44 / 0.07);
  }

  .strip-icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: #363d54;
    transition:
      background-color var(--dur-fast) var(--ease-out),
      color var(--dur-fast) var(--ease-out),
      transform var(--dur-fast) var(--ease-out);
  }

  .strip-icon-btn:hover {
    background: rgb(16 20 44 / 0.065);
    color: #090b12;
  }

  .strip-icon-btn:active {
    transform: scale(0.93);
  }

  .chapter-bar {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 2px;
    min-width: 0;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }

  .chapter-bar.is-scrubbing {
    cursor: ew-resize;
  }

  .chapter-seg {
    position: relative;
    overflow: hidden;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
    min-height: 44px;
    padding: 0 8px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--ink-secondary);
    font-size: 13px;
    font-weight: 500;
    transition:
      background-color var(--dur-fast) var(--ease-out),
      color var(--dur-fast) var(--ease-out);
  }

  .chapter-bar.is-scrubbing .chapter-seg {
    cursor: ew-resize;
  }

  .chapter-seg:hover:not(.is-active) {
    background: rgb(16 20 44 / 0.05);
    color: var(--ink-primary);
  }

  .chapter-seg:focus-visible {
    z-index: 2;
  }

  .chapter-seg.is-complete {
    color: #20263c;
  }

  .chapter-seg.is-active {
    background: rgb(255 255 255 / 0.86);
    color: #090b12;
    font-weight: 600;
    box-shadow: 0 1px 4px rgb(16 20 44 / 0.08);
  }

  .chapter-content {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 0;
    padding-bottom: 4px;
  }

  .chapter-icon {
    width: 17px;
    height: 17px;
    flex-shrink: 0;
    opacity: 0.78;
    transition: opacity var(--dur-fast) var(--ease-out);
  }

  .chapter-seg:hover .chapter-icon,
  .chapter-seg.is-complete .chapter-icon {
    opacity: 0.9;
  }

  .chapter-seg.is-active .chapter-icon {
    opacity: 1;
  }

  .chapter-label {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .chapter-rail {
    position: absolute;
    left: 10px;
    right: 10px;
    bottom: 6px;
    height: 2px;
    border-radius: var(--radius-pill);
    background: rgb(9 11 18 / 0.1);
    overflow: hidden;
    pointer-events: none;
    transition: height var(--dur-fast) var(--ease-out);
  }

  .chapter-bar.is-scrubbing .chapter-seg.is-active .chapter-rail {
    height: 3px;
  }

  .chapter-rail-fill {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: rgb(55 48 235 / 0.42);
    transform-origin: left center;
    transform: scaleX(var(--fill, 0));
    will-change: transform;
  }

  .chapter-seg.is-active .chapter-rail-fill {
    background: var(--cobalt-vivid);
  }

  /* Adapt chapters by actual dock container width so labels never truncate on any viewport */
  @container tour-dock (max-width: 580px) {
    .chapter-seg {
      padding: 4px 2px 6px;
    }

    .chapter-content {
      flex-direction: column;
      gap: 2px;
      padding-bottom: 3px;
    }

    .chapter-icon {
      width: 16px;
      height: 16px;
    }

    .chapter-label {
      font-size: 11px;
      line-height: 1.1;
      letter-spacing: -0.015em;
    }

    .chapter-rail {
      left: 6px;
      right: 6px;
      bottom: 4px;
    }
  }

  @media (max-width: 720px) {
    .demo-dialog {
      width: min(calc(100vw - 16px), calc((100dvh - 124px) * 1.6));
      max-width: calc(100vw - 16px);
    }

    .dialog-shell {
      gap: 8px;
    }

    .story-line {
      font-size: 13.5px;
    }

    .video-window {
      width: min(100%, calc((100dvh - 124px) * 1.6));
      border-radius: 12px;
    }

    .stage-dock {
      gap: 2px;
      padding: 3px;
    }
  }

  /* Art-directed portrait phone Watch tour: tall focused product viewport & editorial header */
  @media (max-width: 720px) and (orientation: portrait) {
    .demo-dialog {
      width: calc(100vw - 24px);
      max-width: min(440px, calc(100vw - 24px));
      max-height: calc(100dvh - 20px);
    }

    .dialog-shell {
      gap: 14px;
      align-items: center;
      max-height: calc(100dvh - 20px);
    }

    .story-slot {
      width: min(100%, calc(100dvh - 246px));
      height: 116px;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      justify-content: flex-end;
      text-align: left;
      padding-inline: 2px;
    }

    .story-block {
      display: flex;
      flex-direction: column;
      gap: 4px;
      width: 100%;
    }

    .story-kicker {
      display: block;
      font-size: 12.5px;
      font-weight: 600;
      line-height: 1.2;
      letter-spacing: -0.01em;
      color: var(--cobalt-vivid);
    }

    .story-headline {
      display: block;
      font-family: var(--font-display);
      font-size: clamp(20px, 5.5vw, 25px);
      font-weight: 540;
      line-height: 1.14;
      letter-spacing: -0.036em;
      color: #090b12;
      text-wrap: balance;
    }

    .story-line {
      font-family: var(--font-sans);
      font-size: 14px;
      font-weight: 430;
      line-height: 1.42;
      letter-spacing: -0.01em;
      color: #3a4258;
    }

    .video-stage {
      width: 100%;
    }

    .video-window {
      width: min(100%, calc(100dvh - 246px));
      aspect-ratio: 1 / 1;
      border-radius: 18px;
      box-shadow:
        0 0 0 1px rgb(16 20 44 / 0.08),
        0 20px 46px -20px rgb(24 30 74 / 0.22);
    }

    .video-poster,
    .tour-video {
      object-fit: cover;
      object-position: var(--fx, 50%) 50%;
      transform: scale(var(--fs, 1));
      transform-origin: 0% var(--foy, 0%);
    }

    .stage-dock {
      width: min(100%, calc(100dvh - 246px));
      gap: 2px;
      padding: 4px;
      border-radius: 16px;
    }
  }

  @media (max-width: 355px) and (orientation: portrait) {
    .demo-dialog {
      width: calc(100vw - 16px);
      max-width: calc(100vw - 16px);
    }

    .dialog-shell {
      gap: 10px;
    }

    .story-slot {
      width: min(100%, calc(100dvh - 216px));
      height: 108px;
    }

    .video-window,
    .stage-dock {
      width: min(100%, calc(100dvh - 216px));
    }

    .story-headline {
      font-size: 19px;
      line-height: 1.14;
    }

    .story-line {
      font-size: 13px;
      line-height: 1.36;
    }

    .stage-dock {
      padding: 3px 2px;
      gap: 1px;
    }

    .chapter-seg {
      padding: 4px 1px 6px;
    }

    .chapter-icon {
      width: 15px;
      height: 15px;
    }

    .chapter-label {
      font-size: 10px;
      letter-spacing: -0.02em;
    }
  }

  @media (max-height: 540px) and (orientation: landscape) {
    .demo-dialog {
      width: min(1040px, calc((100dvh - 96px) * 1.6), calc(100vw - 16px));
      max-width: calc(100vw - 16px);
      max-height: calc(100dvh - 12px);
    }

    .dialog-shell {
      gap: 6px;
      max-height: calc(100dvh - 12px);
    }

    .story-line {
      font-size: 13px;
      line-height: 1.25;
    }

    .video-window {
      width: min(100%, calc((100dvh - 96px) * 1.6));
      border-radius: 12px;
    }

    .stage-dock {
      padding: 2px 3px;
      gap: 4px;
    }

    @container tour-dock (max-width: 600px) {
      .chapter-seg {
        padding: 0 3px;
      }

      .chapter-content {
        flex-direction: row;
        gap: 0;
        padding-bottom: 4px;
      }

      .chapter-icon {
        display: none;
      }

      .chapter-label {
        font-size: 12px;
        line-height: 1.15;
        letter-spacing: -0.01em;
      }
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .demo-dialog,
    .demo-dialog::backdrop,
    .tour-video,
    .strip-icon-btn,
    .chapter-seg,
    .chapter-icon,
    .chapter-rail {
      transition: none;
    }

    .demo-dialog,
    .demo-dialog.is-closing,
    .strip-icon-btn:active {
      transform: none;
    }

    .story-block {
      animation: none;
    }

    .chapter-rail-fill {
      will-change: auto;
    }
  }
</style>
