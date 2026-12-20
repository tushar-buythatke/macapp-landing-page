<script lang="ts">
  import type { ResolvedDownloadOption } from '../lib/platform';
  import { TOUR_SCENES } from '../lib/content';
  import { observeReducedMotion } from '../lib/motion';
  import {
    isConstrainedNetwork,
    observeConstrainedNetwork,
    observeTourVideoSrc,
    selectTourVideoSrc
  } from '../lib/network';
  import OsIcon from './OsIcon.svelte';

  interface Props {
    activeDownload: ResolvedDownloadOption | null;
    isMobile: boolean;
    hasDownloads: boolean;
    dialogOpen: boolean;
    syncTime?: number;
    syncPlaying?: boolean;
    syncToken?: number;
    onWarmDemo?: () => void;
    onExpandDemo: (time: number, shouldPlay: boolean) => void;
  }

  let {
    activeDownload,
    isMobile,
    hasDownloads,
    dialogOpen,
    syncTime = 0,
    syncPlaying = true,
    syncToken = 0,
    onWarmDemo,
    onExpandDemo
  }: Props = $props();

  const initialReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const initialConstrained = isConstrainedNetwork();

  let heroEl: HTMLElement | undefined = $state();
  let videoEl: HTMLVideoElement | undefined = $state();
  let playerShellEl: HTMLElement | undefined = $state();
  let chapterBarEl: HTMLElement | undefined = $state();

  let reducedMotion = $state(initialReduced);
  let constrainedNetwork = $state(initialConstrained);
  let videoSrc = $state(selectTourVideoSrc());
  let isInView = $state(true);
  let videoActivated = $state(false);
  let videoReady = $state(false);
  let isPlaying = $state(false);
  let userWantsPlay = $state(!initialReduced && !initialConstrained);
  let explicitPaused = $state(false);
  let currentTime = $state(0);
  let duration = $state(16.67);
  let videoError = $state(false);
  let isScrubbing = $state(false);
  let scrollProgress = $state(0);
  let exitProgress = $state(0);

  let pendingSeek: number | null = null;
  let suppressNextClick = false;
  let lastVideoSrc = '';

  let canDirectDownload = $derived(!isMobile && Boolean(activeDownload?.available));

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

      return {
        ...scene,
        index,
        start,
        end,
        isActive,
        isComplete,
        fill
      };
    });
  });

  let activeChapter = $derived(chapterStates[activeSceneIndex] ?? chapterStates[0]);

  $effect(() => {
    return observeReducedMotion((isReduced) => {
      const changed = isReduced !== reducedMotion;
      reducedMotion = isReduced;
      if (isReduced) {
        scrollProgress = 0;
        exitProgress = 0;
        if (changed) {
          userWantsPlay = false;
          if (videoEl && !videoEl.paused) {
            videoEl.pause();
          }
        }
      }
    });
  });

  $effect(() => {
    return observeConstrainedNetwork((isConstrained) => {
      const changed = isConstrained !== constrainedNetwork;
      constrainedNetwork = isConstrained;
      if (isConstrained && changed && !isPlaying) {
        userWantsPlay = false;
      }
    });
  });

  // Defer attaching video stream until after initial paint; keep deferred on reduced-motion or Save-Data/2G.
  $effect(() => {
    if (
      videoActivated ||
      reducedMotion ||
      constrainedNetwork ||
      !isInView ||
      typeof window === 'undefined'
    ) {
      return;
    }
    let cancelled = false;
    const rafId = window.requestAnimationFrame(() => {
      if (!cancelled) {
        videoActivated = true;
      }
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  });

  // Keep elapsed time and poster cover smooth if viewport genuinely switches video variant.
  $effect(() => {
    const nextSrc = videoActivated ? videoSrc : '';
    if (nextSrc && lastVideoSrc && nextSrc !== lastVideoSrc) {
      videoReady = false;
      pendingSeek = videoEl && Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : currentTime;
    }
    if (nextSrc) {
      lastVideoSrc = nextSrc;
    }
  });

  $effect(() => {
    return observeTourVideoSrc((nextSrc) => {
      videoSrc = nextSrc;
    });
  });

  // Smooth reversible scroll coupling from sky hero into the feature showcase.
  $effect(() => {
    if (reducedMotion || typeof window === 'undefined') return;

    let rafId = 0;
    let targetHp = 0;
    let currentHp = 0;
    let targetHx = 0;
    let currentHx = 0;

    const tick = () => {
      currentHp += (targetHp - currentHp) * 0.16;
      currentHx += (targetHx - currentHx) * 0.16;
      const hpSettled = Math.abs(targetHp - currentHp) < 0.0008;
      const hxSettled = Math.abs(targetHx - currentHx) < 0.0008;
      if (hpSettled && hxSettled) {
        currentHp = targetHp;
        currentHx = targetHx;
        rafId = 0;
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
      scrollProgress = currentHp;
      exitProgress = currentHx;
    };

    const onScroll = () => {
      if (!heroEl) return;
      const vh = window.innerHeight || 1;
      const span = Math.max(320, Math.min(640, vh * 0.65));
      targetHp = Math.max(0, Math.min(1, window.scrollY / span));

      const rect = heroEl.getBoundingClientRect();
      const exitSpan = Math.max(260, vh * 0.72);
      targetHx = Math.max(0, Math.min(1, (vh - rect.bottom) / exitSpan));

      if (!rafId) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  });

  // Pause hero video when scrolled away to preserve performance and battery.
  $effect(() => {
    const node = playerShellEl;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        isInView = entries[0]?.isIntersecting ?? false;
      },
      { threshold: 0.08 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  });

  let lastSyncedToken = 0;

  // Sync hero playback position and play/pause intent when returning from Watch tour.
  $effect(() => {
    if (syncToken === lastSyncedToken) return;
    lastSyncedToken = syncToken;
    const clamped = clampVideoTime(syncTime);
    currentTime = clamped;
    userWantsPlay = syncPlaying;
    explicitPaused = !syncPlaying;
    if (syncPlaying && !videoActivated) {
      videoActivated = true;
    }
    if (videoEl) {
      if (videoEl.readyState >= 1) {
        pendingSeek = null;
        if (Math.abs(videoEl.currentTime - clamped) > 0.05) {
          videoEl.currentTime = clamped;
        }
      } else {
        pendingSeek = clamped;
      }
    }
  });

  // Single-playback guard: honor explicit user play/pause while suppressing passive reduced-motion autoplay.
  $effect(() => {
    const video = videoEl;
    if (!video || videoError || !videoActivated) return;

    if (dialogOpen || !isInView || !userWantsPlay) {
      if (!video.paused) {
        video.pause();
      }
      return;
    }

    if (!isScrubbing) {
      video.play().catch(() => {});
    }
  });

  // Smooth 60fps chapter fill sync while playing.
  $effect(() => {
    if (!isPlaying || isScrubbing || videoError || reducedMotion || typeof window === 'undefined') {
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

  // Horizontal pointer drag across any chapter segment scrubs smoothly to exact timestamps.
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
          // Ignore if pointer capture is unavailable.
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
        // Ignore if capture was already released.
      }

      if (!didDrag) return;
      didDrag = false;

      if (applyFinalSeek) {
        scrubToTime(timeFromClientX(bar, event.clientX));
      }

      isScrubbing = false;
      if (wasPlayingBeforeDrag && !dialogOpen && !videoError && videoEl) {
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
    if (!videoActivated) {
      videoActivated = true;
      pendingSeek = clamped;
      return;
    }
    if (videoEl && videoEl.readyState >= 1) {
      videoEl.currentTime = clamped;
    } else {
      pendingSeek = clamped;
    }
  }

  function togglePlayback() {
    const video = videoEl;
    if (!videoActivated) {
      explicitPaused = false;
      userWantsPlay = true;
      pendingSeek = currentTime;
      videoActivated = true;
      if (video) {
        if (!video.getAttribute('src')) {
          video.src = videoSrc;
        }
        video.play().catch(() => {});
      }
      return;
    }
    if (!video) return;

    if (video.paused) {
      explicitPaused = false;
      userWantsPlay = true;
      video.play().catch(() => {});
    } else {
      explicitPaused = true;
      userWantsPlay = false;
      video.pause();
    }
  }

  function seekTo(time: number, resume = true) {
    const clamped = clampVideoTime(time);
    currentTime = clamped;
    userWantsPlay = resume;
    if (resume) {
      explicitPaused = false;
    }
    if (!videoActivated) {
      pendingSeek = clamped;
      videoActivated = true;
      if (videoEl) {
        if (!videoEl.getAttribute('src')) {
          videoEl.src = videoSrc;
        }
        if (resume) {
          videoEl.play().catch(() => {});
        }
      }
      return;
    }
    const video = videoEl;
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

  function chapterShouldPlay(): boolean {
    if (reducedMotion) return userWantsPlay;
    return userWantsPlay || !explicitPaused;
  }

  function handleChapterClick(startTime: number) {
    if (suppressNextClick) {
      suppressNextClick = false;
      return;
    }
    seekTo(startTime, chapterShouldPlay());
  }

  function handleChapterKeydown(event: KeyboardEvent, index: number) {
    const bar = chapterBarEl;
    if (!bar) return;

    if (event.shiftKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      seekTo(currentTime + delta, chapterShouldPlay());
      return;
    }

    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      const nextIndex = Math.max(0, Math.min(chapterStates.length - 1, index + delta));
      const buttons = bar.querySelectorAll<HTMLButtonElement>('[data-chapter-index]');
      if (nextIndex !== index) {
        buttons[nextIndex]?.focus({ preventScroll: true });
        seekTo(chapterStates[nextIndex].start, chapterShouldPlay());
      } else {
        seekTo(currentTime + delta, chapterShouldPlay());
      }
      return;
    }

    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      const targetIndex = event.key === 'Home' ? 0 : chapterStates.length - 1;
      const buttons = bar.querySelectorAll<HTMLButtonElement>('[data-chapter-index]');
      buttons[targetIndex]?.focus({ preventScroll: true });
      seekTo(chapterStates[targetIndex].start, chapterShouldPlay());
    }
  }

  function handleLoadedMetadata() {
    const video = videoEl;
    if (!video) return;
    if (Number.isFinite(video.duration) && video.duration > 0) {
      duration = video.duration;
    }
    if (pendingSeek !== null) {
      const target = clampVideoTime(pendingSeek);
      pendingSeek = null;
      if (Math.abs(video.currentTime - target) > 0.05) {
        video.currentTime = target;
      }
      currentTime = target;
    }
    if (!dialogOpen && isInView && userWantsPlay && !isScrubbing) {
      video.play().catch(() => {});
    }
  }

  function handleExpand(time = currentTime) {
    const liveTime = videoEl && Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : time;
    const shouldPlay =
      Boolean(videoEl && !videoEl.paused) ||
      userWantsPlay ||
      (!reducedMotion && constrainedNetwork && !explicitPaused);
    currentTime = liveTime;
    if (videoEl && !videoEl.paused) {
      videoEl.pause();
    }
    onExpandDemo(liveTime, shouldPlay);
  }

  let heroStyle = $derived(
    reducedMotion
      ? '--hp: 0; --hx: 0;'
      : `--hp: ${scrollProgress.toFixed(4)}; --hx: ${exitProgress.toFixed(4)};`
  );
</script>

<section id="top" class="hero" bind:this={heroEl} style={heroStyle}>
  <div class="sky" aria-hidden="true">
    <div class="sky-track sky-far">
      <div class="sky-tile"></div>
      <div class="sky-tile sky-tile-flip"></div>
      <div class="sky-tile"></div>
    </div>
    <div class="sky-track sky-near">
      <div class="sky-tile"></div>
      <div class="sky-tile sky-tile-flip"></div>
      <div class="sky-tile"></div>
    </div>
    <div class="sky-light sky-light-blue"></div>
    <div class="sky-light sky-light-violet"></div>
    <div class="sky-veil"></div>
  </div>
  <div class="hero-handoff" aria-hidden="true"></div>
  <div class="container hero-inner">
    <div class="editorial-header">
      <picture class="app-mark-wrap">
        <source
          type="image/webp"
          srcset="/media/BuyhatkeMark-132.webp 132w, /media/BuyhatkeMark-198.webp 198w"
          sizes="(max-width: 720px) 54px, 66px"
        />
        <img
          class="app-mark"
          src="/media/BuyhatkeMark-132.png"
          alt=""
          width="66"
          height="66"
          fetchpriority="high"
        />
      </picture>
      <div class="hero-copy-stack">
        <h1 class="hero-title">
          <span class="title-mask"><span class="title-line">Shop smarter</span></span>{' '}<span
            class="title-mask"><span class="title-line title-line-2">with Buyhatke</span></span
          >
        </h1>
        <div class="cta-col">
          <p class="hero-lead">
            See how prices change, compare stores and catch a better fare.<br />
            All in one desktop app.
          </p>
          <div class="hero-actions">
            {#if canDirectDownload && activeDownload}
              <a class="btn-primary" href={activeDownload.href} download={activeDownload.filename}>
                <OsIcon name={activeDownload.osIcon} size={18} />
                <span>{activeDownload.buttonLabel}</span>
              </a>
            {:else if isMobile && hasDownloads}
              <a class="btn-primary" href="#download">
                <OsIcon name="download" size={18} />
                <span>Get desktop app</span>
              </a>
            {:else if hasDownloads}
              <a class="btn-primary" href="#download">
                <OsIcon name="download" size={18} />
                <span>Choose your platform</span>
              </a>
            {:else}
              <a class="btn-primary" href="#download">
                <OsIcon name="download" size={18} />
                <span>Preview platforms</span>
              </a>
            {/if}

            <button
              type="button"
              class="btn-glass"
              onpointerenter={() => !constrainedNetwork && onWarmDemo?.()}
              onfocus={() => !constrainedNetwork && onWarmDemo?.()}
              onclick={() => handleExpand(currentTime)}
            >
              <OsIcon name="play" size={14} /> Watch tour
            </button>
          </div>

          <p class="hero-meta">
            {#if !hasDownloads}
              Desktop preview builds for macOS 14+, Windows x64, and Linux.
              <span class="meta-dot" aria-hidden="true">·</span>
              <a class="meta-link" href="#download">Platform availability</a>
            {:else if isMobile}
              Desktop preview for macOS 14+, Windows x64, and Linux.
              <span class="meta-dot" aria-hidden="true">·</span>
              <a class="meta-link" href="#download">See all 4 builds</a>
            {:else if activeDownload}
              {activeDownload.previewSummary}
              {#if activeDownload.sizeLabel}
                <span class="meta-dot" aria-hidden="true">·</span>
                <span class="tabular-nums">{activeDownload.sizeLabel}</span>
              {/if}
              <span class="meta-dot" aria-hidden="true">·</span>
              <a class="meta-link" href="#download">All platforms</a>
            {:else}
              Preview builds for macOS 14+, Windows x64, and Linux.
              <span class="meta-dot" aria-hidden="true">·</span>
              <a class="meta-link" href="#download">All platforms</a>
            {/if}
          </p>
        </div>
      </div>
    </div>

    <!-- Fully framed uncropped 16:10 interactive 48fps tour player -->
    <div id="tour" class="hero-player" bind:this={playerShellEl}>
      <div class="player-entrance">
      <div class="player-frame">
        <div class="video-viewport">
          <img
            src="/media/home.webp"
            alt={videoError ? 'Buyhatke desktop shopping app' : ''}
            aria-hidden={videoError ? undefined : 'true'}
            class="video-poster"
            width="1600"
            height="1000"
            fetchpriority="high"
            decoding="async"
          />
          {#if !videoError}
            <!-- svelte-ignore a11y_media_has_caption -->
            <video
              bind:this={videoEl}
              class={['hero-video', videoReady && 'is-ready']}
              src={videoActivated ? videoSrc : undefined}
              muted
              loop
              playsinline
              preload={videoActivated ? 'metadata' : 'none'}
              onloadedmetadata={handleLoadedMetadata}
              onloadeddata={() => {
                videoReady = true;
              }}
              oncanplay={() => {
                videoReady = true;
                if (!dialogOpen && isInView && userWantsPlay && !isScrubbing && videoEl?.paused) {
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
          {/if}
        </div>

        <div class="player-dock">
          <button
            type="button"
            class="dock-btn play-btn"
            aria-label={isPlaying ? 'Pause app tour' : 'Play app tour'}
            onclick={togglePlayback}
          >
            {#if isPlaying}
              <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <rect x="6" y="5" width="4.5" height="14" rx="1.2" />
                <rect x="13.5" y="5" width="4.5" height="14" rx="1.2" />
              </svg>
            {:else}
              <OsIcon name="play" size={14} />
            {/if}
          </button>

          <div class="mobile-status" aria-live="off">
            <span class="status-chapter">{activeChapter.label}</span>
            <span class="status-dot" aria-hidden="true">·</span>
            <span class="status-time tabular-nums">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>

          <div
            class={['chapter-bar', isScrubbing && 'is-scrubbing']}
            role="group"
            aria-label="App tour chapters"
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
                <span class="chapter-wash" aria-hidden="true"></span>
                <span class="chapter-content">
                  <img
                    src={chapter.icon}
                    alt=""
                    class="chapter-icon"
                    width="18"
                    height="18"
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
            class="dock-btn expand-btn"
            aria-label="Expand full screen tour dialog"
            onpointerenter={() => !constrainedNetwork && onWarmDemo?.()}
            onfocus={() => !constrainedNetwork && onWarmDemo?.()}
            onclick={() => handleExpand(currentTime)}
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            </svg>
            <span class="expand-label">Expand</span>
          </button>
        </div>
      </div>
      </div>
    </div>
  </div>
</section>

<style>
  .hero {
    --hp: 0;
    --hx: 0;
    position: relative;
    padding-top: calc(var(--nav-height) + clamp(0.85rem, 2vh, 1.65rem));
    padding-bottom: clamp(3rem, 6vw, 5.25rem);
    overflow: clip;
  }

  .hero-handoff {
    position: absolute;
    inset: auto 0 0;
    height: clamp(220px, 34vh, 380px);
    pointer-events: none;
    z-index: 1;
    background:
      radial-gradient(64% 80% at 64% 96%, rgb(192 178 255 / 0.24), transparent 72%),
      radial-gradient(52% 72% at 24% 88%, rgb(176 202 255 / 0.18), transparent 70%),
      linear-gradient(180deg, transparent 0%, rgb(247 248 253 / 0.72) 72%, var(--bg-canvas) 100%);
    opacity: calc(0.65 + var(--hx) * 0.35);
  }

  .sky {
    position: absolute;
    inset: 0 0 auto;
    height: min(1180px, 100%);
    overflow: hidden;
    pointer-events: none;
    background: #c9d9ff;
    mask-image: linear-gradient(black 58%, transparent 100%);
    -webkit-mask-image: linear-gradient(black 58%, transparent 100%);
    transform: translate3d(0, calc(var(--hp) * 26px), 0);
    will-change: transform;
  }

  .sky-track {
    position: absolute;
    top: -6%;
    bottom: -6%;
    left: 0;
    width: calc(max(100vw, 1120px) * 3);
    display: flex;
    will-change: transform;
  }

  .sky-tile {
    flex: 0 0 calc(100% / 3);
    width: calc(100% / 3);
    height: 100%;
    background: url('/media/sky.webp') center top / 100% 100% no-repeat;
  }

  .sky-tile-flip {
    transform: scaleX(-1.004);
  }

  .sky-near {
    top: -12%;
    bottom: 2%;
    opacity: 0.4;
    mix-blend-mode: screen;
  }

  .sky-light {
    position: absolute;
    inset: -18% -16%;
    pointer-events: none;
    will-change: transform, opacity;
  }

  .sky-light-blue {
    background:
      radial-gradient(54% 48% at 28% 36%, rgb(96 168 255 / 0.46), transparent 68%),
      radial-gradient(46% 42% at 74% 58%, rgb(118 112 255 / 0.4), transparent 70%);
    opacity: 0.72;
  }

  .sky-light-violet {
    background:
      radial-gradient(52% 46% at 72% 28%, rgb(174 134 255 / 0.44), transparent 68%),
      radial-gradient(48% 40% at 34% 66%, rgb(146 166 255 / 0.34), transparent 72%);
    opacity: 0.74;
  }

  .sky-veil {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: radial-gradient(64% 46% at 50% 24%, rgb(255 255 255 / 0.46), transparent 74%);
  }

  @media (prefers-reduced-motion: no-preference) {
    .sky-far {
      animation: sky-cloud-travel 42s linear -6s infinite;
    }

    .sky-near {
      animation: sky-cloud-travel 26s linear -11s infinite;
    }

    .sky-light-blue {
      animation: sky-light-shift-a 8s ease-in-out -2s infinite alternate;
    }

    .sky-light-violet {
      animation: sky-light-shift-b 10.5s ease-in-out -4.2s infinite alternate;
    }

    @keyframes sky-cloud-travel {
      from {
        transform: translate3d(0, 0, 0);
      }
      to {
        transform: translate3d(-66.666667%, 0, 0);
      }
    }

    @keyframes sky-light-shift-a {
      from {
        transform: translate3d(-14%, -4%, 0) scale(1.03);
        opacity: 0.52;
      }
      to {
        transform: translate3d(16%, 6%, 0) scale(1.12);
        opacity: 0.98;
      }
    }

    @keyframes sky-light-shift-b {
      from {
        transform: translate3d(15%, 5%, 0) scale(1.1);
        opacity: 0.96;
      }
      to {
        transform: translate3d(-15%, -5%, 0) scale(0.98);
        opacity: 0.46;
      }
    }
  }

  .app-mark-wrap {
    display: block;
    line-height: 0;
  }

  .app-mark {
    width: 66px;
    height: 66px;
    filter: drop-shadow(0 10px 18px rgb(66 69 193 / 0.16));
    object-fit: contain;
  }

  .hero-inner {
    position: relative;
    z-index: 3;
  }

  .editorial-header {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 22px;
    padding: clamp(32px, 6.2vh, 78px) 0 clamp(38px, 6.2vh, 74px);
  }

  .hero-copy-stack {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 22px;
  }

  .hero-title {
    font-size: clamp(2.25rem, 4.2vw, 4rem);
    font-weight: 520;
    line-height: 1.08;
    letter-spacing: -0.052em;
    color: #080b18;
  }

  .title-mask {
    display: inline-block;
    overflow: hidden;
    vertical-align: bottom;
    padding-bottom: 0.1em;
    margin-bottom: -0.1em;
  }

  .title-line {
    display: inline-block;
  }

  @media (prefers-reduced-motion: no-preference) {
    .title-line {
      animation: headline-rise 580ms var(--ease-calm) both;
    }

    .title-line-2 {
      animation-delay: 75ms;
    }

    .hero-lead {
      animation: hero-settle 500ms var(--ease-calm) 130ms both;
    }

    .hero-actions {
      animation: hero-settle 500ms var(--ease-calm) 195ms both;
    }

    .hero-meta {
      animation: hero-settle 460ms var(--ease-calm) 255ms both;
    }

    .player-entrance {
      animation: tour-arrive 680ms var(--ease-calm) 140ms both;
    }

    @keyframes headline-rise {
      from {
        transform: translate3d(0, 108%, 0);
      }
      to {
        transform: translate3d(0, 0, 0);
      }
    }

    @keyframes hero-settle {
      from {
        opacity: 0;
        transform: translate3d(0, 12px, 0);
      }
      to {
        opacity: 1;
        transform: translate3d(0, 0, 0);
      }
    }

    @keyframes tour-arrive {
      from {
        opacity: 0.78;
        transform: translate3d(0, 22px, 0) scale(0.986);
      }
      to {
        opacity: 1;
        transform: translate3d(0, 0, 0) scale(1);
      }
    }
  }

  .cta-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
  }

  .hero-lead {
    max-width: 55ch;
    font-size: clamp(15px, 1.14vw, 17px);
    line-height: 1.55;
    color: #1f2438;
    margin-bottom: 6px;
  }

  .hero .btn-primary {
    background: #090b12;
    border-color: #090b12;
    box-shadow: 0 4px 14px rgb(23 24 77 / 0.16);
  }

  .hero .btn-primary:hover {
    background: #202435;
    border-color: #202435;
  }

  .hero .btn-glass {
    background: rgb(255 255 255 / 0.62);
    border-color: rgb(255 255 255 / 0.72);
    box-shadow: 0 4px 14px rgb(23 24 77 / 0.08);
  }

  .hero .btn-glass:hover {
    background: rgb(255 255 255 / 0.88);
  }

  .hero-actions {
    margin-top: 6px;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 10px;
  }

  .hero-actions a,
  .hero-actions button {
    font-size: 14px;
    min-height: 43px;
    padding: 0 20px;
  }

  .hero-meta {
    margin: 4px 0 0;
    font-size: 12.5px;
    color: #22263f;
    line-height: 1.45;
  }

  .meta-dot {
    margin-inline: 6px;
    opacity: 0.55;
  }

  .meta-link {
    color: #22263f;
    font-weight: 500;
    text-decoration: underline;
    text-underline-offset: 3px;
    text-decoration-color: rgb(34 38 63 / 0.36);
  }

  .meta-link:hover {
    text-decoration-color: #090b12;
  }

  /* Uncropped 16:10 48fps interactive player with restrained scroll poise */
  .hero-player {
    margin-top: clamp(0.75rem, 2vh, 1.5rem);
    width: min(100%, 980px, 114svh);
    min-width: 0;
    margin-inline: auto;
    scroll-margin-top: 78px;
  }

  .player-frame {
    padding: 7px;
    border-radius: 24px;
    background: rgb(255 255 255 / 0.84);
    border: 1px solid rgb(255 255 255 / 0.94);
    box-shadow:
      0 2px 6px rgb(16 20 44 / 0.04),
      0 26px 60px -22px rgb(28 34 86 / 0.2);
    transform: translate3d(0, calc((1 - var(--hp)) * 10px - var(--hx) * 8px), 0)
      scale(calc(0.992 + var(--hp) * 0.008 - var(--hx) * 0.012));
    will-change: transform;
  }

  .video-viewport {
    position: relative;
    aspect-ratio: 16 / 10;
    width: 100%;
    border-radius: 17px;
    overflow: hidden;
    background: #eef1fa;
    box-shadow: 0 0 0 1px rgb(9 11 18 / 0.07);
  }

  .video-poster,
  .hero-video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    background: #eef1fa;
  }

  .video-poster {
    z-index: 1;
  }

  .hero-video {
    z-index: 2;
    opacity: 0;
    transition: opacity 260ms var(--ease-out);
  }

  .hero-video.is-ready {
    opacity: 1;
  }

  /* Integrated chapter navigation bar below the uncropped 16:10 frame */
  .player-dock {
    container-type: inline-size;
    container-name: hero-dock;
    margin-top: 7px;
    padding: 2px 2px 1px;
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas: 'play chapters expand';
    align-items: center;
    gap: 6px;
  }

  .dock-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 44px;
    min-height: 44px;
    padding: 0 11px;
    border-radius: 14px;
    border: 1px solid rgb(9 11 18 / 0.08);
    background: #ffffff;
    color: var(--ink-primary);
    font-size: 13px;
    font-weight: 500;
    flex-shrink: 0;
    box-shadow: 0 1px 2px rgb(16 20 44 / 0.04);
    transition:
      background-color var(--dur-fast) var(--ease-out),
      border-color var(--dur-fast) var(--ease-out),
      color var(--dur-fast) var(--ease-out),
      box-shadow var(--dur-fast) var(--ease-out);
  }

  .dock-btn:hover {
    border-color: rgb(9 11 18 / 0.2);
    background: #f6f8fd;
    box-shadow: 0 3px 8px -4px rgb(16 20 44 / 0.16);
  }

  .play-btn {
    grid-area: play;
    width: 44px;
    padding: 0;
  }

  .expand-btn {
    grid-area: expand;
    padding: 0 14px;
  }

  .mobile-status {
    grid-area: status;
    display: none;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 0;
    white-space: nowrap;
  }

  .status-chapter {
    font-size: 13px;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .status-dot {
    color: var(--ink-soft);
    opacity: 0.7;
  }

  .status-time {
    font-size: 12.5px;
    font-weight: 500;
    color: var(--ink-muted);
  }

  .chapter-bar {
    grid-area: chapters;
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 4px;
    min-width: 0;
    padding: 3px;
    border-radius: 14px;
    background: rgb(15 20 42 / 0.045);
    border: 1px solid rgb(9 11 18 / 0.06);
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
    min-height: 36px;
    padding: 0 8px;
    border-radius: 11px;
    border: 1px solid transparent;
    background: transparent;
    color: var(--ink-secondary);
    font-size: 13px;
    font-weight: 500;
    transition:
      background-color var(--dur-fast) var(--ease-out),
      border-color var(--dur-fast) var(--ease-out),
      color var(--dur-fast) var(--ease-out),
      box-shadow var(--dur-fast) var(--ease-out);
  }

  .chapter-bar.is-scrubbing .chapter-seg {
    cursor: ew-resize;
  }

  .chapter-seg:hover:not(.is-active) {
    background: rgb(255 255 255 / 0.62);
    color: var(--ink-primary);
  }

  .chapter-seg:focus-visible {
    z-index: 2;
  }

  .chapter-seg.is-complete {
    color: #1f2438;
  }

  .chapter-seg.is-active {
    background: #ffffff;
    color: #090b12;
    font-weight: 600;
    border-color: rgb(9 11 18 / 0.09);
    box-shadow:
      0 2px 8px -3px rgb(16 20 44 / 0.16),
      0 1px 2px rgb(16 20 44 / 0.05);
  }

  .chapter-wash {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: linear-gradient(90deg, rgb(55 48 235 / 0.05) 0%, rgb(78 70 255 / 0.1) 100%);
    transform-origin: left center;
    transform: scaleX(var(--fill, 0));
    opacity: 0;
    pointer-events: none;
    transition: opacity var(--dur-fast) var(--ease-out);
  }

  .chapter-seg.is-active .chapter-wash {
    opacity: 1;
  }

  .chapter-content {
    position: relative;
    z-index: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 0;
    padding-bottom: 3px;
  }

  .chapter-icon {
    width: 18px;
    height: 18px;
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
    left: 9px;
    right: 9px;
    bottom: 4px;
    height: 2.5px;
    border-radius: var(--radius-pill);
    background: rgb(9 11 18 / 0.08);
    overflow: hidden;
    pointer-events: none;
    transition: height var(--dur-fast) var(--ease-out);
  }

  .chapter-bar.is-scrubbing .chapter-seg.is-active .chapter-rail {
    height: 3.5px;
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
    background: linear-gradient(90deg, var(--cobalt-vivid) 0%, var(--cobalt-bright) 100%);
  }

  @container hero-dock (max-width: 620px) {
    .expand-label {
      display: none;
    }

    .expand-btn {
      width: 40px;
      padding: 0;
    }

    .chapter-seg {
      padding: 0 4px;
    }

    .chapter-icon {
      display: none;
    }

    .chapter-label {
      font-size: 12px;
    }
  }

  @media (max-width: 960px) {
    .hero-player {
      width: 100%;
    }
  }

  @media (max-width: 720px) {
    .hero {
      padding-top: calc(var(--nav-height) + 0.35rem);
      padding-bottom: 2.25rem;
    }

    .sky {
      height: 760px;
    }

    .app-mark {
      width: 54px;
      height: 54px;
    }

    .editorial-header,
    .hero-copy-stack {
      gap: 18px;
    }

    .editorial-header {
      padding: 28px 0 30px;
    }

    .hero-lead {
      max-width: 34ch;
      font-size: 15.5px;
      line-height: 1.54;
    }

    .hero-lead br {
      display: none;
    }

    .hero-actions {
      width: 100%;
    }

    .hero-actions a,
    .hero-actions button {
      flex: 1 1 auto;
      min-height: 46px;
      padding: 0 15px;
      font-size: 14.5px;
    }

    .hero-meta {
      max-width: 36ch;
      font-size: 13.5px;
      line-height: 1.48;
      color: #252b44;
    }

    .player-frame {
      padding: 5px;
      border-radius: 18px;
    }

    .video-viewport {
      border-radius: 13px;
    }

    .player-dock {
      margin-top: 6px;
      padding: 1px;
      grid-template-columns: auto minmax(0, 1fr) auto;
      grid-template-areas:
        'play status expand'
        'chapters chapters chapters';
      gap: 6px;
    }

    .dock-btn {
      min-width: 42px;
      min-height: 42px;
      border-radius: 12px;
    }

    .play-btn,
    .expand-btn {
      width: 42px;
      height: 42px;
      padding: 0;
    }

    .expand-label {
      display: none;
    }

    .mobile-status {
      display: flex;
    }

    .chapter-bar {
      padding: 3px;
      gap: 3px;
      border-radius: 13px;
    }

    .chapter-seg {
      min-height: 48px;
      padding: 5px 2px 7px;
      border-radius: 10px;
    }

    .chapter-content {
      flex-direction: column;
      gap: 3px;
      padding-bottom: 2px;
    }

    .chapter-icon {
      display: block;
    }

    .chapter-label {
      font-size: 11.5px;
      line-height: 1.1;
      letter-spacing: -0.015em;
    }

    .chapter-rail {
      left: 6px;
      right: 6px;
      bottom: 3px;
    }
  }

  @media (max-width: 360px) {
    .player-frame {
      padding: 4px;
    }

    .chapter-bar {
      gap: 2px;
      padding: 2px;
    }

    .chapter-seg {
      padding: 5px 1px 7px;
    }

    .chapter-label {
      font-size: 10.5px;
    }
  }

  @media (max-height: 680px) and (min-height: 521px) {
    .hero {
      padding-top: calc(var(--nav-height) + 0.35rem);
    }

    .editorial-header,
    .hero-copy-stack {
      gap: 16px;
    }

    .editorial-header {
      padding: clamp(16px, 3.5vh, 40px) 0 clamp(20px, 3.8vh, 44px);
    }

    .app-mark {
      width: 56px;
      height: 56px;
    }
  }

  @media (max-height: 520px) {
    .hero {
      padding-top: 56px;
      padding-bottom: 2rem;
    }

    .editorial-header,
    .hero-copy-stack {
      gap: 10px;
    }

    .editorial-header {
      padding: 8px 0 16px;
    }

    .app-mark {
      width: 44px;
      height: 44px;
    }

    .hero-title {
      font-size: clamp(1.75rem, 3.5vw, 2.5rem);
      line-height: 1.06;
    }

    .cta-col {
      gap: 7px;
    }

    .hero-lead {
      font-size: 14px;
      line-height: 1.38;
      margin-bottom: 2px;
      max-width: 66ch;
    }

    .hero-lead br {
      display: none;
    }

    .hero-actions {
      margin-top: 2px;
    }

    .hero-actions a,
    .hero-actions button {
      min-height: 38px;
      padding: 0 16px;
      font-size: 13.5px;
    }

    .hero-meta {
      margin-top: 2px;
      font-size: 12px;
      line-height: 1.35;
    }

    .hero-player {
      margin-top: 0.35rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sky,
    .sky-far,
    .sky-near,
    .sky-light-blue,
    .sky-light-violet,
    .player-entrance,
    .player-frame,
    .title-line,
    .hero-lead,
    .hero-actions,
    .hero-meta {
      animation: none !important;
      transform: none !important;
      opacity: 1 !important;
      will-change: auto;
    }

    .sky-near {
      opacity: 0.25 !important;
    }

    .sky-light-blue,
    .sky-light-violet {
      opacity: 0.6 !important;
    }

    .dock-btn,
    .chapter-seg,
    .chapter-wash,
    .chapter-icon,
    .chapter-rail,
    .hero-video {
      transition: none;
    }

    .chapter-rail-fill {
      will-change: auto;
    }
  }
</style>
