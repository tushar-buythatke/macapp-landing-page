<script lang="ts">
  import { onMount } from 'svelte';
  import { WORKSPACES } from '../lib/content';
  import { isConstrainedNetwork, observeConstrainedNetwork } from '../lib/network';
  import ScreenshotLightbox from './ScreenshotLightbox.svelte';

  const scenes = [
    ['Products', 'Worth it at this price?', 'Check the deal score and bank offers for Sony’s WH-1000XM5.', '#c0b2ff'],
    ['History', 'See the last price drop.', 'Trace the same headphones over time and set a price alert.', '#8ac5ef'],
    ['Flights', 'A day can make a difference.', 'Compare nearby dates and fares for the same route.', '#93cbff'],
    ['Hotels', 'A stay in Goa.', 'See what different booking sites charge for the same hotel.', '#ffc49c'],
    ['Deals', 'What’s cheaper today?', 'Browse price drops by category and store.', '#ffada4'],
    ['Gifts', 'Spend less on a gift.', 'Compare discounts on vouchers from your favourite brands.', '#f0a8ea'],
    ['Medicine', 'Compare pharmacies.', 'Check medicine prices across stores before ordering.', '#7ad6cd'],
    ['Tools', 'Beyond shopping.', 'Find comparisons for groceries, meals and rides.', '#bdb9f9'],
    ['Home', 'Back to your stores.', 'Open Super Browse or paste a product link to check its price.', '#97bcff']
  ].map(([label, title, detail, tint]) => ({
    ...WORKSPACES.find((w) => w.label === label)!,
    title,
    detail,
    tint
  }));

  // Curated scroll narrative: Products -> History -> Flights -> Hotels (never changes Light/Dark theme).
  const chapters = [0, 1, 2, 3] as const;
  const AUTO_DWELL_MS = 4200;
  const decodedCache = new Set<string>();
  const inFlightCache = new Set<string>();

  function resolveShot(index: number, isDark: boolean): string {
    const base = scenes[index]?.screenshot ?? scenes[0].screenshot;
    return isDark ? base.replace('.webp', '-dark.webp') : base;
  }

  function warmShot(url: string) {
    if (
      constrainedNetwork ||
      typeof window === 'undefined' ||
      decodedCache.has(url) ||
      inFlightCache.has(url)
    ) {
      return;
    }
    inFlightCache.add(url);
    const img = new Image();
    img.src = url;
    img
      .decode()
      .then(() => {
        decodedCache.add(url);
      })
      .catch(() => {})
      .finally(() => {
        inFlightCache.delete(url);
      });
  }

  function warmNeighbors(index: number, night: boolean) {
    if (!nearViewport || constrainedNetwork) return;
    const count = scenes.length;
    const next1 = (index + 1) % count;
    const prev1 = (index - 1 + count) % count;

    warmShot(resolveShot(next1, night));
    warmShot(resolveShot(prev1, night));
  }

  let track: HTMLElement | undefined = $state();
  let stageEl: HTMLElement | undefined = $state();
  let dockEl: HTMLElement | undefined = $state();
  let indicatorEl: HTMLElement | undefined = $state();

  const initialConstrained = isConstrainedNetwork();

  let active = $state(0);
  let dark = $state(false);
  let open = $state(false);
  let reduced = $state(false);
  let constrainedNetwork = $state(initialConstrained);
  let userPaused = $state(initialConstrained);
  let inView = $state(false);
  let nearViewport = $state(false);
  let pageHidden = $state(false);
  let indicatorReady = $state(false);
  let indicatorMotionReady = $state(false);
  let scrollDir = $state<1 | -1>(1);
  let stageProgress = $state(0);
  let entryProgress = $state(1);
  let exitProgress = $state(0);

  let currentSrc = $state(resolveShot(0, false));
  let previousSrc = $state<string | null>(null);
  let incomingVisible = $state(true);
  let swipeOffset = $state(0);
  let isSwiping = $state(false);

  let targetIndex = 0;
  let targetDark = false;
  let requestToken = 0;
  let fadeTimer = 0;
  let fadeRaf1 = 0;
  let fadeRaf2 = 0;
  let dwellElapsed = 0;
  let suppressClick = false;
  let lastScrollChapter = 0;

  let previews = $derived(
    scenes.map((item) => ({
      ...item,
      screenshot: dark ? item.screenshot.replace('.webp', '-dark.webp') : item.screenshot
    }))
  );

  let current = $derived(previews[active] ?? previews[0]);

  let canAutoPlay = $derived(
    !userPaused && !reduced && inView && !open && !pageHidden && !isSwiping
  );

  function setDockRemaining(remaining: number) {
    const value = reduced ? 1 : Math.max(0, Math.min(1, remaining));
    dockEl?.style.setProperty('--rem', value.toFixed(4));
  }

  function resetDwell() {
    dwellElapsed = 0;
    setDockRemaining(1);
  }

  let indicatorRaf = 0;

  // Position single continuous active underline using dock-local offsets (transform/scroll safe).
  function syncIndicator(animate: boolean) {
    if (!dockEl || !indicatorEl) return;
    const btn = dockEl.querySelector<HTMLButtonElement>(`[data-dock-index="${active}"]`);
    if (!btn) return;

    const pad = Math.min(14, Math.max(8, Math.round(btn.offsetWidth * 0.16)));
    const x = btn.offsetLeft + pad;
    const y = btn.offsetTop + btn.offsetHeight - 6.5;
    const w = Math.max(16, btn.offsetWidth - pad * 2);

    if (!animate || reduced) {
      indicatorMotionReady = false;
    }

    indicatorEl.style.setProperty('--ix', `${x.toFixed(1)}px`);
    indicatorEl.style.setProperty('--iy', `${y.toFixed(1)}px`);
    indicatorEl.style.setProperty('--iw', `${w.toFixed(1)}px`);

    if (!indicatorReady) {
      indicatorReady = true;
    }

    if (!reduced && !indicatorMotionReady) {
      if (indicatorRaf) window.cancelAnimationFrame(indicatorRaf);
      indicatorRaf = window.requestAnimationFrame(() => {
        indicatorRaf = 0;
        indicatorMotionReady = true;
      });
    }
  }

  function clearFadePending() {
    if (fadeTimer) {
      window.clearTimeout(fadeTimer);
      fadeTimer = 0;
    }
    if (fadeRaf1) {
      window.cancelAnimationFrame(fadeRaf1);
      fadeRaf1 = 0;
    }
    if (fadeRaf2) {
      window.cancelAnimationFrame(fadeRaf2);
      fadeRaf2 = 0;
    }
  }

  function commitImage(nextSrc: string) {
    clearFadePending();

    if (nextSrc === currentSrc) {
      incomingVisible = true;
      return;
    }

    if (reduced) {
      previousSrc = null;
      currentSrc = nextSrc;
      incomingVisible = true;
      return;
    }

    // Keep settled frame underneath while the decoded next frame crossfades in.
    if (incomingVisible || !previousSrc) {
      previousSrc = currentSrc;
    }
    currentSrc = nextSrc;
    incomingVisible = false;

    fadeRaf1 = window.requestAnimationFrame(() => {
      fadeRaf1 = 0;
      fadeRaf2 = window.requestAnimationFrame(() => {
        fadeRaf2 = 0;
        incomingVisible = true;
      });
    });

    fadeTimer = window.setTimeout(() => {
      previousSrc = null;
      fadeTimer = 0;
    }, 360);
  }

  async function selectScene(index: number, dir?: 1 | -1) {
    const count = scenes.length;
    const wrapped = ((index % count) + count) % count;
    const direction: 1 | -1 = dir ?? (wrapped >= targetIndex ? 1 : -1);

    targetIndex = wrapped;
    scrollDir = direction;
    active = wrapped;
    resetDwell();

    const night = targetDark;
    const nextSrc = resolveShot(wrapped, night);
    const token = ++requestToken;

    warmNeighbors(wrapped, night);

    if (decodedCache.has(nextSrc)) {
      commitImage(nextSrc);
      return;
    }

    const img = new Image();
    img.src = nextSrc;
    try {
      await img.decode();
      decodedCache.add(nextSrc);
    } catch {
      if (token === requestToken) {
        commitImage(nextSrc);
      }
      return;
    }

    if (token === requestToken) {
      commitImage(nextSrc);
    }
  }

  // Only explicit user clicks on the Light / Dark toggle may change preview theme.
  async function setPreviewTheme(night: boolean) {
    if (night === targetDark && dark === night) return;
    targetDark = night;
    dark = night;

    const index = targetIndex;
    const nextSrc = resolveShot(index, night);
    const token = ++requestToken;

    warmNeighbors(index, night);

    if (decodedCache.has(nextSrc)) {
      commitImage(nextSrc);
      return;
    }

    const img = new Image();
    img.src = nextSrc;
    try {
      await img.decode();
      decodedCache.add(nextSrc);
    } catch {
      if (token === requestToken) {
        commitImage(nextSrc);
      }
      return;
    }

    if (token === requestToken) {
      commitImage(nextSrc);
    }
  }

  function stepBy(delta: number) {
    void selectScene(targetIndex + delta, delta >= 0 ? 1 : -1);
  }

  function togglePause() {
    if (reduced) return;
    userPaused = !userPaused;
  }

  function handleScreenClick() {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    open = true;
  }

  function handleScreenKeydown(event: KeyboardEvent) {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      stepBy(1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      stepBy(-1);
    }
  }

  function handleDockKeydown(event: KeyboardEvent, index: number) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    const next = (index + delta + scenes.length) % scenes.length;
    void selectScene(next, delta);
    const buttons = dockEl?.querySelectorAll<HTMLButtonElement>('.dock-item');
    buttons?.[next]?.focus({ preventScroll: true });
  }

  $effect(() => {
    void active;
    syncIndicator(true);
  });

  $effect(() => {
    if (reduced) {
      setDockRemaining(1);
      syncIndicator(false);
    }
  });

  $effect(() => {
    if (!canAutoPlay) return;

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(Math.max(0, now - lastTime), 100);
      lastTime = now;
      dwellElapsed += dt;

      if (dwellElapsed >= AUTO_DWELL_MS) {
        const nextIndex = (targetIndex + 1) % scenes.length;
        void selectScene(nextIndex, 1);
      } else {
        setDockRemaining(1 - dwellElapsed / AUTO_DWELL_MS);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    setDockRemaining(1 - dwellElapsed / AUTO_DWELL_MS);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  });

  function attachSwipe(node: HTMLElement) {
    let pointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let lockedHorizontal = false;

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      pointerId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      startTime = Date.now();
      lockedHorizontal = false;
      isSwiping = false;
      swipeOffset = 0;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (pointerId !== event.pointerId) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;

      if (!lockedHorizontal) {
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) {
          pointerId = null;
          return;
        }
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          lockedHorizontal = true;
          isSwiping = true;
          try {
            node.setPointerCapture(event.pointerId);
          } catch {
            // Optional capture on synthetic events.
          }
        }
      }

      if (lockedHorizontal) {
        swipeOffset = reduced ? 0 : Math.max(-90, Math.min(90, dx * 0.36));
      }
    };

    const finish = (event: PointerEvent, cancelled: boolean) => {
      if (pointerId !== event.pointerId) return;
      const dx = event.clientX - startX;
      const elapsed = Math.max(1, Date.now() - startTime);
      const velocity = Math.abs(dx) / elapsed;
      const wasHorizontal = lockedHorizontal;

      pointerId = null;
      lockedHorizontal = false;
      isSwiping = false;
      swipeOffset = 0;

      if (!cancelled && wasHorizontal) {
        suppressClick = true;
        window.setTimeout(() => {
          suppressClick = false;
        }, 90);

        if (Math.abs(dx) >= 42 || (Math.abs(dx) >= 22 && velocity > 0.34)) {
          stepBy(dx < 0 ? 1 : -1);
        }
      }
    };

    const onPointerUp = (event: PointerEvent) => finish(event, false);
    const onPointerCancel = (event: PointerEvent) => finish(event, true);

    node.addEventListener('pointerdown', onPointerDown);
    node.addEventListener('pointermove', onPointerMove);
    node.addEventListener('pointerup', onPointerUp);
    node.addEventListener('pointercancel', onPointerCancel);

    return () => {
      node.removeEventListener('pointerdown', onPointerDown);
      node.removeEventListener('pointermove', onPointerMove);
      node.removeEventListener('pointerup', onPointerUp);
      node.removeEventListener('pointercancel', onPointerCancel);
    };
  }

  onMount(() => {
    pageHidden = document.hidden;
    const onVisibilityChange = () => {
      pageHidden = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const stopConstrained = observeConstrainedNetwork((isConstrained) => {
      const changed = isConstrained !== constrainedNetwork;
      constrainedNetwork = isConstrained;
      if (isConstrained && changed) {
        userPaused = true;
      }
    });

    // Defer below-fold Retina gallery captures; on Save-Data/2G load only when actually visible.
    let nearObserver: IntersectionObserver | undefined;
    if (track && !constrainedNetwork && 'IntersectionObserver' in window) {
      nearObserver = new IntersectionObserver(
        (entries) => {
          if (entries[0]?.isIntersecting) {
            nearViewport = true;
            warmShot(resolveShot(targetIndex, targetDark));
            warmShot(resolveShot((targetIndex + 1) % scenes.length, targetDark));
            nearObserver?.disconnect();
          }
        },
        { rootMargin: '160px 0px' }
      );
      nearObserver.observe(track);
    } else if (!('IntersectionObserver' in window)) {
      nearViewport = true;
    }

    let observer: IntersectionObserver | undefined;
    if (stageEl && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          if (entry.isIntersecting) {
            nearViewport = true;
          }
          const nextInView = entry.isIntersecting && entry.intersectionRatio >= 0.15;
          if (nextInView && !inView && !userPaused) {
            resetDwell();
          }
          inView = nextInView;
        },
        { threshold: [0, 0.15, 0.5] }
      );
      observer.observe(stageEl);
    } else {
      inView = true;
      nearViewport = true;
    }

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let rafId = 0;

    setDockRemaining(1);
    syncIndicator(false);

    let dockResizeObserver: ResizeObserver | undefined;
    if (dockEl && 'ResizeObserver' in window) {
      dockResizeObserver = new ResizeObserver(() => {
        syncIndicator(false);
      });
      dockResizeObserver.observe(dockEl);
    }

    if (document.fonts?.ready) {
      document.fonts.ready.then(() => syncIndicator(false)).catch(() => {});
    }

    function update() {
      rafId = 0;
      reduced = motion.matches;
      if (!track) return;

      const vh = window.innerHeight || 1;
      const { top, height } = track.getBoundingClientRect();
      const span = height - vh;

      if (reduced || open || vh <= 620 || span <= 0) {
        stageProgress = 0;
        entryProgress = 1;
        exitProgress = 0;
        return;
      }

      const entryStart = vh * 0.9;
      const entryEnd = vh * 0.06;
      entryProgress = Math.max(0, Math.min(1, (entryStart - top) / Math.max(1, entryStart - entryEnd)));

      const exitSpan = Math.max(240, vh * 0.78);
      exitProgress = top < -span ? Math.max(0, Math.min(1, (-span - top) / exitSpan)) : 0;

      if (top > 40) {
        stageProgress = 0;
        if (lastScrollChapter !== 0) {
          lastScrollChapter = 0;
          void selectScene(chapters[0], -1);
        }
        return;
      }

      if (top < -span - 40) {
        stageProgress = 1;
        return;
      }

      const p = Math.max(0, Math.min(1, -top / span));
      stageProgress = p;

      const boundaries = [0.24, 0.52, 0.78];
      let nextChapter = lastScrollChapter;
      if (lastScrollChapter < 3 && p >= boundaries[lastScrollChapter] + 0.015) {
        nextChapter = lastScrollChapter + 1;
      } else if (lastScrollChapter > 0 && p <= boundaries[lastScrollChapter - 1] - 0.015) {
        nextChapter = lastScrollChapter - 1;
      }

      const directChapter =
        p < boundaries[0] ? 0 : p < boundaries[1] ? 1 : p < boundaries[2] ? 2 : 3;
      if (Math.abs(directChapter - lastScrollChapter) > 1) {
        nextChapter = directChapter;
      }

      if (nextChapter !== lastScrollChapter) {
        const dir: 1 | -1 = nextChapter > lastScrollChapter ? 1 : -1;
        lastScrollChapter = nextChapter;
        void selectScene(chapters[nextChapter], dir);
      }
    }

    function schedule() {
      if (!rafId) rafId = window.requestAnimationFrame(update);
    }

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    motion.addEventListener('change', schedule);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (indicatorRaf) window.cancelAnimationFrame(indicatorRaf);
      clearFadePending();
      stopConstrained();
      dockResizeObserver?.disconnect();
      nearObserver?.disconnect();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      motion.removeEventListener('change', schedule);
    };
  });
</script>

<section id="features" bind:this={track} aria-label="Explore Buyhatke">
  <div
    bind:this={stageEl}
    class={['stage', dark && 'dark']}
    style={`--tint: ${current.tint}; --sp: ${stageProgress.toFixed(4)}; --entry: ${entryProgress.toFixed(4)}; --exit: ${exitProgress.toFixed(4)}; --dir: ${scrollDir};`}
  >
    <div class="inside">
      <div class="copy" aria-live={canAutoPlay ? 'off' : 'polite'}>
        <div class="copy-meta">
          <small>{current.label}</small>

          <div class="controls-row">
            <div class="theme-switch" role="group" aria-label="App preview theme">
              <button
                type="button"
                class={['theme-option', !dark && 'is-active']}
                aria-pressed={!dark}
                onpointerenter={() => warmShot(resolveShot(active, false))}
                onfocus={() => warmShot(resolveShot(active, false))}
                onclick={() => void setPreviewTheme(false)}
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
                onpointerenter={() => warmShot(resolveShot(active, true))}
                onfocus={() => warmShot(resolveShot(active, true))}
                onclick={() => void setPreviewTheme(true)}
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
                ? 'Auto-rotation paused for reduced motion'
                : userPaused
                  ? 'Resume feature auto-rotation'
                  : 'Pause feature auto-rotation'}
              title={reduced
                ? 'Auto-rotation paused'
                : userPaused
                  ? 'Resume auto-rotation'
                  : 'Pause auto-rotation'}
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
        </div>

        {#key active}
          <div class="caption">
            <h2>{current.title}</h2>
            <p>{current.detail}</p>
          </div>
        {/key}
      </div>

      <div class="screen-wrap" {@attach attachSwipe}>
        <button
          type="button"
          class={['screen', isSwiping && 'is-swiping']}
          aria-label={`Enlarge ${current.label}`}
          style:transform={swipeOffset ? `translate3d(${swipeOffset.toFixed(1)}px, 0, 0)` : undefined}
          onclick={handleScreenClick}
          onkeydown={handleScreenKeydown}
        >
          {#if nearViewport && previousSrc}
            <img
              class="shot shot-base"
              src={previousSrc}
              alt=""
              width="2944"
              height="1840"
              decoding="async"
              aria-hidden="true"
              draggable="false"
            />
          {/if}
          {#if nearViewport}
            <img
              class={['shot', 'shot-top', incomingVisible && 'is-visible']}
              src={currentSrc}
              alt={current.screenshotAlt}
              width="2944"
              height="1840"
              loading="lazy"
              decoding="async"
              onload={() => {
                decodedCache.add(currentSrc);
              }}
              draggable="false"
            />
          {/if}
        </button>
      </div>

      <div
        bind:this={dockEl}
        class={['dock', !canAutoPlay && 'is-paused', reduced && 'is-reduced']}
        role="group"
        aria-label="Buyhatke desktop screens"
      >
        {#each scenes as scene, i (scene.id)}
          <button
            type="button"
            class="dock-item"
            data-dock-index={i}
            aria-pressed={active === i}
            onpointerenter={() => nearViewport && warmShot(resolveShot(i, dark))}
            onfocus={() => nearViewport && warmShot(resolveShot(i, dark))}
            onclick={() => void selectScene(i)}
            onkeydown={(event) => handleDockKeydown(event, i)}
          >
            <img src={scene.icon} alt="" width="28" height="28" loading="lazy" decoding="async" />
            <span>{scene.label}</span>
          </button>
        {/each}
        <span
          bind:this={indicatorEl}
          class={[
            'dock-indicator',
            indicatorReady && 'is-ready',
            indicatorMotionReady && !reduced && 'is-animating'
          ]}
          aria-hidden="true"
        >
          <span class="dock-indicator-fill"></span>
        </span>
      </div>
    </div>
  </div>
</section>

<ScreenshotLightbox
  {open}
  workspaces={previews}
  activeIndex={active}
  onSelect={(i) => {
    void selectScene(i);
  }}
  onClose={() => {
    open = false;
  }}
/>

<style>
  section {
    mask-image: linear-gradient(transparent 0%, black 11svh, black calc(100% - 9svh), transparent 100%);
    -webkit-mask-image: linear-gradient(transparent 0%, black 11svh, black calc(100% - 9svh), transparent 100%);
    height: 290svh;
    margin-top: -3svh;
    position: relative;
    scroll-margin-top: 0;
  }

  .stage {
    height: 100svh;
    position: sticky;
    top: 0;
    display: grid;
    place-items: center;
    padding-top: 66px;
    isolation: isolate;
    color: #101423;
    transition: color 0.5s var(--ease-out);
  }

  .stage::before,
  .stage::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
  }

  .stage::before {
    background-color: var(--tint);
    background-image: radial-gradient(
      ellipse at calc(68% + var(--sp, 0) * 6%) calc(52% - var(--sp, 0) * 4%),
      transparent 10%,
      #f7f8fddd 74%
    );
    opacity: calc((0.55 + var(--entry, 1) * 0.45) * (1 - var(--exit, 0) * 0.32));
    transition: background-color 0.72s var(--ease-out);
  }

  .stage::after {
    background-color: #2b3460;
    background-color: color-mix(in srgb, var(--tint) 34%, #10162d);
    background-image: radial-gradient(
      ellipse 72% 68% at calc(66% + var(--sp, 0) * 6%) calc(50% - var(--sp, 0) * 4%),
      rgb(255 255 255 / 0.05) 0%,
      rgb(14 19 40 / 0.58) 54%,
      #0e1328 84%
    );
    opacity: 0;
    transition:
      opacity 0.6s var(--ease-out),
      background-color 0.72s var(--ease-out);
  }

  .dark {
    color: #ffffff;
  }

  .dark::after {
    opacity: 1;
  }

  .dark button:focus-visible {
    outline-color: #a8b4ff;
  }

  .inside {
    width: min(94vw, 1240px);
    display: grid;
    grid-template-columns: minmax(250px, 24%) minmax(0, 1fr);
    gap: clamp(14px, 2.2svh, 20px) clamp(24px, 3vw, 44px);
    align-items: center;
    transform: translate3d(0, calc((1 - var(--entry, 1)) * 26px - var(--exit, 0) * 16px), 0)
      scale(calc(0.974 + var(--entry, 1) * 0.026 - var(--exit, 0) * 0.016));
    opacity: calc(0.45 + var(--entry, 1) * 0.55 - var(--exit, 0) * 0.22);
    will-change: transform, opacity;
  }

  .copy {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    min-width: 0;
  }

  .copy-meta {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0;
  }

  small {
    font-size: 13px;
    font-weight: 600;
    letter-spacing: -0.01em;
    opacity: 0.78;
  }

  .caption {
    margin-top: 12px;
  }

  h2 {
    color: inherit;
    font-size: clamp(27px, 2.8vw, 42px);
    font-weight: 520;
    line-height: 1.09;
    letter-spacing: -0.042em;
    margin: 0 0 12px;
    text-wrap: balance;
  }

  p {
    font-size: 15px;
    line-height: 1.56;
    opacity: 0.82;
    max-width: 31ch;
  }

  button {
    padding: 0;
    border: none;
    color: inherit;
    background: none;
    cursor: pointer;
    font: inherit;
  }

  .controls-row {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    flex-shrink: 0;
  }

  .theme-switch {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    padding: 3px;
    border-radius: 9999px;
    background: rgb(16 20 35 / 0.08);
    border: 1px solid rgb(16 20 35 / 0.11);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    transition:
      background-color 0.35s var(--ease-out),
      border-color 0.35s var(--ease-out);
  }

  .dark .theme-switch {
    background: rgb(255 255 255 / 0.1);
    border-color: rgb(255 255 255 / 0.16);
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
    color: rgb(16 20 35 / 0.7);
    transition:
      background-color 0.22s var(--ease-out),
      color 0.22s var(--ease-out),
      box-shadow 0.22s var(--ease-out);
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

  .dark .theme-option {
    color: rgb(255 255 255 / 0.72);
  }

  .dark .theme-option:hover {
    color: #ffffff;
  }

  .dark .theme-option.is-active {
    background: rgb(255 255 255 / 0.94);
    color: #0d1226;
    box-shadow: 0 2px 8px rgb(0 0 0 / 0.3);
  }

  .pause-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    border-radius: 9999px;
    background: rgb(16 20 35 / 0.08);
    border: 1px solid rgb(16 20 35 / 0.11);
    color: rgb(16 20 35 / 0.78);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    transition:
      background-color 0.22s var(--ease-out),
      border-color 0.22s var(--ease-out),
      color 0.22s var(--ease-out),
      box-shadow 0.22s var(--ease-out);
  }

  .pause-btn:hover:not(:disabled) {
    background: rgb(255 255 255 / 0.78);
    color: #090b12;
  }

  .pause-btn.is-paused {
    background: #ffffff;
    color: #090b12;
    box-shadow: 0 1px 3px rgb(16 20 35 / 0.12);
  }

  .dark .pause-btn {
    background: rgb(255 255 255 / 0.1);
    border-color: rgb(255 255 255 / 0.16);
    color: rgb(255 255 255 / 0.84);
  }

  .dark .pause-btn:hover:not(:disabled) {
    background: rgb(255 255 255 / 0.2);
    color: #ffffff;
  }

  .dark .pause-btn.is-paused {
    background: rgb(255 255 255 / 0.94);
    color: #0d1226;
  }

  .pause-btn:disabled {
    opacity: 0.45;
    cursor: default;
  }

  @media (min-width: 801px) {
    .copy-meta {
      display: contents;
    }

    small {
      order: 1;
    }

    .caption {
      order: 2;
      margin-top: 14px;
    }

    .controls-row {
      order: 3;
      margin-top: 20px;
    }
  }

  .screen-wrap {
    width: min(100%, max(320px, calc((100svh - 178px) * 1.6)));
    justify-self: center;
    touch-action: pan-y;
  }

  .screen {
    display: block;
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 10;
    cursor: zoom-in;
    border-radius: 14px;
    overflow: hidden;
    background: #e9edf8;
    box-shadow:
      0 26px 58px -20px rgb(26 34 86 / 0.32),
      0 0 0 1px rgb(255 255 255 / 0.62);
    transition:
      transform 0.24s var(--ease-out),
      box-shadow 0.45s var(--ease-out),
      background-color 0.45s var(--ease-out);
  }

  .dark .screen {
    background: #141a30;
    box-shadow:
      0 28px 66px -18px rgb(4 6 18 / 0.72),
      0 0 0 1px rgb(255 255 255 / 0.16);
  }

  .screen.is-swiping {
    transition: none;
  }

  .shot {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: contain;
    border-radius: inherit;
    user-select: none;
    -webkit-user-drag: none;
    pointer-events: none;
  }

  .shot-base {
    z-index: 1;
    opacity: 1;
  }

  .shot-top {
    z-index: 2;
    opacity: 0;
    transition: opacity 0.34s var(--ease-out);
  }

  .shot-top.is-visible {
    opacity: 1;
  }

  .dock {
    position: relative;
    grid-column: 1 / -1;
    display: flex;
    justify-content: center;
    gap: clamp(4px, 0.9vw, 12px);
  }

  .dock-item {
    position: relative;
    display: grid;
    place-items: center;
    gap: 5px;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.2;
    width: 78px;
    min-height: 62px;
    padding: 7px 6px 10px;
    border-radius: 14px;
    opacity: 0.7;
    transition:
      opacity 0.22s var(--ease-out),
      background-color 0.22s var(--ease-out),
      box-shadow 0.22s var(--ease-out);
  }

  .dock-item img {
    transition:
      transform 0.26s var(--ease-out),
      filter 0.26s var(--ease-out);
  }

  .dock-item:hover {
    opacity: 0.94;
    background: rgb(16 20 35 / 0.045);
  }

  .dark .dock-item:hover {
    background: rgb(255 255 255 / 0.06);
  }

  .dock-item:hover img {
    transform: translateY(-1px) scale(1.04);
  }

  .dock-item[aria-pressed='true'] {
    opacity: 1;
    font-weight: 620;
    background: rgb(255 255 255 / 0.64);
    box-shadow:
      0 2px 10px -4px rgb(16 20 35 / 0.14),
      inset 0 0 0 1px rgb(255 255 255 / 0.8);
  }

  .dark .dock-item[aria-pressed='true'] {
    background: rgb(255 255 255 / 0.11);
    box-shadow:
      0 4px 14px -4px rgb(0 0 0 / 0.36),
      inset 0 0 0 1px rgb(255 255 255 / 0.16);
  }

  .dock-item[aria-pressed='true'] img {
    transform: translateY(-2px) scale(1.07);
    filter: drop-shadow(0 4px 6px rgb(73 77 141 / 0.22));
  }

  .dark .dock-item[aria-pressed='true'] img {
    filter: drop-shadow(0 4px 8px rgb(0 0 0 / 0.42));
  }

  .dock-item:focus:not(:focus-visible) {
    outline: none;
  }

  .dock-indicator {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 2;
    width: var(--iw, 0px);
    height: 2.5px;
    border-radius: 9999px;
    background: rgb(16 20 35 / 0.14);
    overflow: hidden;
    pointer-events: none;
    opacity: 0;
    transform: translate3d(var(--ix, 0px), var(--iy, 0px), 0);
  }

  .dock-indicator.is-ready {
    opacity: 1;
  }

  .dock-indicator.is-animating {
    transition:
      transform 0.3s var(--ease-out),
      width 0.3s var(--ease-out),
      background-color 0.35s var(--ease-out);
  }

  .dark .dock-indicator {
    background: rgb(255 255 255 / 0.2);
  }

  .dock-indicator-fill {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: inherit;
    background: #101423;
    transform-origin: left center;
    transform: scaleX(var(--rem, 1));
    will-change: transform;
    transition:
      opacity 0.22s var(--ease-out),
      background-color 0.35s var(--ease-out);
  }

  .dark .dock-indicator-fill {
    background: #ffffff;
  }

  .dock.is-paused:not(.is-reduced) .dock-indicator-fill {
    opacity: 0.78;
  }

  .dock.is-reduced .dock-indicator-fill {
    transform: scaleX(1);
    will-change: auto;
  }

  @media (prefers-reduced-motion: no-preference) {
    .caption {
      animation: captionEnter 0.36s var(--ease-out) both;
    }

    @keyframes captionEnter {
      from {
        opacity: 0;
        transform: translate3d(0, calc(var(--dir, 1) * 8px), 0);
      }
      to {
        opacity: 1;
        transform: translate3d(0, 0, 0);
      }
    }
  }

  @media (max-width: 800px) {
    section {
      height: 245svh;
      margin-top: -2svh;
    }

    .stage {
      padding: 62px 0 10px;
    }

    .inside {
      grid-template-columns: 100%;
      width: min(92vw, 560px);
      gap: clamp(12px, 2svh, 18px);
    }

    .copy {
      align-items: stretch;
      text-align: left;
    }

    .copy-meta {
      flex-direction: row;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
    }

    small {
      font-size: 13.5px;
    }

    .controls-row {
      gap: 6px;
    }

    .theme-option {
      height: 34px;
      padding: 0 11px;
      font-size: 12.5px;
      gap: 4px;
    }

    .pause-btn {
      width: 38px;
      height: 38px;
    }

    .caption {
      margin-top: 8px;
      min-height: 82px;
    }

    h2 {
      font-size: clamp(24px, 6.4vw, 30px);
      margin-bottom: 6px;
    }

    p {
      font-size: 15px;
      line-height: 1.5;
      max-width: 40ch;
    }

    .screen-wrap {
      width: 100%;
    }

    .screen {
      border-radius: 10px;
    }

    .dock {
      flex-wrap: wrap;
      gap: 6px 2px;
    }

    .dock-item {
      width: calc(20% - 2px);
      font-size: 11.5px;
      min-height: 56px;
      padding: 6px 2px 9px;
      gap: 4px;
    }

    .dock-item img {
      width: 24px;
      height: 24px;
    }

    .dock-indicator {
      height: 2px;
    }
  }

  @media (max-width: 380px) {
    .copy-meta {
      flex-wrap: wrap;
      row-gap: 8px;
    }

    .theme-option {
      height: 32px;
      padding: 0 9px;
      font-size: 12px;
    }

    .pause-btn {
      width: 36px;
      height: 36px;
    }

    .dock {
      gap: 6px 4px;
    }

    .dock-item {
      width: calc(33.333% - 4px);
      min-height: 52px;
      padding: 5px 4px 10px;
      font-size: 11.5px;
      gap: 3px;
    }

    .dock-item img {
      width: 22px;
      height: 22px;
    }
  }

  @media (max-height: 620px), (prefers-reduced-motion: reduce) {
    section,
    .stage {
      height: auto;
    }

    section {
      margin-top: 0;
      mask-image: none;
      -webkit-mask-image: none;
    }

    .stage::before {
      opacity: 1;
    }

    .inside {
      transform: none !important;
      opacity: 1 !important;
      will-change: auto;
    }

    .stage {
      position: relative;
      padding: 78px 0 24px;
    }

    .inside {
      gap: 14px clamp(20px, 3vw, 36px);
    }

    .dock {
      flex-wrap: wrap;
    }

    .dock-item {
      min-height: 54px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .stage,
    .stage::before,
    .stage::after,
    .theme-switch,
    .theme-option,
    .pause-btn,
    .screen,
    .shot-top,
    .dock-item,
    .dock-item img,
    .dock-indicator,
    .dock-indicator-fill {
      transition: none;
    }

    .dock-indicator-fill {
      transform: scaleX(1);
      will-change: auto;
    }

    .dock-item:hover img,
    .dock-item[aria-pressed='true'] img {
      transform: none;
    }
  }
</style>
