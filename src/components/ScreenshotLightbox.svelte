<script lang="ts">
  import type { WorkspaceItem } from '../lib/content';
  import { observeReducedMotion } from '../lib/motion';
  import { isConstrainedNetwork, observeConstrainedNetwork } from '../lib/network';
  import OsIcon from './OsIcon.svelte';

  interface Props {
    open: boolean;
    workspaces: readonly WorkspaceItem[];
    activeIndex: number;
    onSelect: (index: number) => void;
    onClose: () => void;
  }

  const MIN_ZOOM = 1;
  const MAX_ZOOM = 3;
  const ZOOM_STEP = 0.5;
  const KEY_PAN_STEP = 76;

  let { open, workspaces, activeIndex, onSelect, onClose }: Props = $props();

  let dialogEl: HTMLDialogElement | undefined = $state();
  let viewportEl: HTMLDivElement | undefined = $state();
  let mediaEl: HTMLDivElement | undefined = $state();

  let zoom = $state(1);
  let panX = $state(0);
  let panY = $state(0);
  let swipeOffset = $state(0);
  let isInteracting = $state(false);
  let reducedMotion = $state(false);
  let constrainedNetwork = $state(isConstrainedNetwork());
  let statusText = $state('');

  let previousFocus: HTMLElement | null = null;
  let pendingIndex = 0;
  let currentDisplayed = '';
  let displayedSrc = $state('');
  let decodeToken = 0;

  const decodedUrls = new Set<string>();
  const inFlightUrls = new Set<string>();

  let activeWorkspace = $derived(workspaces[activeIndex] ?? workspaces[0]);
  let zoomPercent = $derived(Math.round(zoom * 100));
  let isZoomed = $derived(zoom > 1.01);

  function warmUrl(url: string | undefined) {
    if (!url || typeof window === 'undefined' || decodedUrls.has(url) || inFlightUrls.has(url)) {
      return;
    }
    inFlightUrls.add(url);
    const img = new Image();
    img.src = url;
    img
      .decode()
      .then(() => {
        decodedUrls.add(url);
      })
      .catch(() => {})
      .finally(() => {
        inFlightUrls.delete(url);
      });
  }

  $effect(() => {
    pendingIndex = activeIndex;
  });

  $effect(() => {
    const targetSrc = activeWorkspace?.screenshot ?? '';
    if (!targetSrc) return;

    const commitSrc = (src: string) => {
      currentDisplayed = src;
      displayedSrc = src;
    };

    if (!open) {
      commitSrc(targetSrc);
      return;
    }

    const count = workspaces.length;
    if (count > 1 && !constrainedNetwork) {
      warmUrl(workspaces[(activeIndex + 1) % count]?.screenshot);
      warmUrl(workspaces[(activeIndex + 2) % count]?.screenshot);
      warmUrl(workspaces[(activeIndex - 1 + count) % count]?.screenshot);
    }

    if (!currentDisplayed || currentDisplayed === targetSrc || decodedUrls.has(targetSrc)) {
      commitSrc(targetSrc);
      return;
    }

    const token = ++decodeToken;
    const img = new Image();
    img.src = targetSrc;
    img
      .decode()
      .then(() => {
        decodedUrls.add(targetSrc);
        if (token === decodeToken) {
          commitSrc(targetSrc);
        }
      })
      .catch(() => {
        if (token === decodeToken) {
          commitSrc(targetSrc);
        }
      });

    return () => {
      if (token === decodeToken) {
        decodeToken += 1;
      }
    };
  });

  $effect(() => {
    return observeConstrainedNetwork((isConstrained) => {
      constrainedNetwork = isConstrained;
    });
  });

  $effect(() => {
    return observeReducedMotion((isReduced) => {
      reducedMotion = isReduced;
      if (isReduced) {
        swipeOffset = 0;
      }
    });
  });

  $effect(() => {
    const dialog = dialogEl;
    if (!dialog) return;

    if (open && !dialog.open) {
      previousFocus =
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== document.body &&
        document.activeElement !== document.documentElement
          ? document.activeElement
          : null;
      resetTransform(false);
      dialog.showModal();
      dialog.focus({ preventScroll: true });
    } else if (!open && dialog.open) {
      dialog.close();
    }
  });

  // Reset zoom and pan whenever switching screenshots while open.
  $effect(() => {
    const workspace = workspaces[activeIndex];
    if (!workspace) return;
    zoom = 1;
    panX = 0;
    panY = 0;
    swipeOffset = 0;
    if (open) {
      statusText = `${workspace.label} screenshot, 100 percent zoom`;
    }
  });

  // Keep pan clamped on viewport resize or orientation change.
  $effect(() => {
    if (!open || typeof window === 'undefined') return;
    const handleResize = () => {
      const clamped = clampPan(panX, panY, zoom);
      panX = clamped.x;
      panY = clamped.y;
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  });

  // Keyboard shortcuts for zoom, pan, and workspace stepping while dialog is open.
  $effect(() => {
    const dialog = dialogEl;
    if (!open || !dialog) return;

    const handleKeydown = (event: KeyboardEvent) => {
      if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        stepZoom(ZOOM_STEP);
      } else if (event.key === '-' || event.key === '_') {
        event.preventDefault();
        stepZoom(-ZOOM_STEP);
      } else if (event.key === '0') {
        event.preventDefault();
        resetTransform(true);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        if (zoom > 1.01) {
          nudgePan(KEY_PAN_STEP, 0);
        } else {
          stepWorkspace(-1);
        }
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        if (zoom > 1.01) {
          nudgePan(-KEY_PAN_STEP, 0);
        } else {
          stepWorkspace(1);
        }
      } else if (event.key === 'ArrowUp' && zoom > 1.01) {
        event.preventDefault();
        nudgePan(0, KEY_PAN_STEP);
      } else if (event.key === 'ArrowDown' && zoom > 1.01) {
        event.preventDefault();
        nudgePan(0, -KEY_PAN_STEP);
      }
    };

    dialog.addEventListener('keydown', handleKeydown);
    return () => dialog.removeEventListener('keydown', handleKeydown);
  });

  function clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }

  function getPanBounds(targetZoom: number) {
    if (!viewportEl || !mediaEl) {
      return { maxX: 0, maxY: 0 };
    }
    const viewW = viewportEl.clientWidth;
    const viewH = viewportEl.clientHeight;
    const baseW = mediaEl.offsetWidth;
    const baseH = mediaEl.offsetHeight;
    return {
      maxX: Math.max(0, (baseW * targetZoom - viewW) / 2),
      maxY: Math.max(0, (baseH * targetZoom - viewH) / 2)
    };
  }

  function clampPan(nextX: number, nextY: number, targetZoom: number) {
    if (targetZoom <= 1.01) {
      return { x: 0, y: 0 };
    }
    const { maxX, maxY } = getPanBounds(targetZoom);
    return {
      x: clamp(nextX, -maxX, maxX),
      y: clamp(nextY, -maxY, maxY)
    };
  }

  function setZoomAtPoint(targetZoom: number, clientX?: number, clientY?: number) {
    const clampedZoom = Number(clamp(targetZoom, MIN_ZOOM, MAX_ZOOM).toFixed(3));
    if (clampedZoom <= 1.01) {
      zoom = 1;
      panX = 0;
      panY = 0;
      statusText = `${activeWorkspace.label} screenshot, 100 percent zoom`;
      return;
    }

    let nextPanX = panX * (clampedZoom / zoom);
    let nextPanY = panY * (clampedZoom / zoom);

    if (viewportEl && clientX !== undefined && clientY !== undefined) {
      const rect = viewportEl.getBoundingClientRect();
      const ox = clientX - (rect.left + rect.width / 2);
      const oy = clientY - (rect.top + rect.height / 2);
      const ratio = clampedZoom / zoom;
      nextPanX = ox - (ox - panX) * ratio;
      nextPanY = oy - (oy - panY) * ratio;
    }

    const clamped = clampPan(nextPanX, nextPanY, clampedZoom);
    zoom = clampedZoom;
    panX = clamped.x;
    panY = clamped.y;
    statusText = `${activeWorkspace.label} screenshot, ${Math.round(clampedZoom * 100)} percent zoom`;
  }

  function stepZoom(delta: number) {
    isInteracting = false;
    const snapped = Math.round((zoom + delta) * 2) / 2;
    setZoomAtPoint(snapped);
  }

  function resetTransform(announce: boolean) {
    isInteracting = false;
    zoom = 1;
    panX = 0;
    panY = 0;
    swipeOffset = 0;
    if (announce) {
      statusText = `${activeWorkspace.label} screenshot reset to 100 percent zoom`;
    }
  }

  function toggleQuickZoom() {
    isInteracting = false;
    if (isZoomed) {
      resetTransform(true);
    } else {
      setZoomAtPoint(2);
    }
  }

  function nudgePan(deltaX: number, deltaY: number) {
    isInteracting = false;
    const clamped = clampPan(panX + deltaX, panY + deltaY, zoom);
    panX = clamped.x;
    panY = clamped.y;
  }

  function stepWorkspace(delta: number) {
    const count = workspaces.length;
    if (!count) return;
    const nextIndex = (pendingIndex + delta + count) % count;
    pendingIndex = nextIndex;
    onSelect(nextIndex);
  }

  function handleDialogClose() {
    resetTransform(false);
    if (open) {
      onClose();
    }
    if (previousFocus && document.contains(previousFocus)) {
      previousFocus.focus({ preventScroll: true });
    }
    previousFocus = null;
  }

  function handleBackdropClick(event: MouseEvent) {
    if (event.target === dialogEl) {
      onClose();
    }
  }

  function attachGestures(node: HTMLDivElement) {
    const pointers = new Map<number, { x: number; y: number }>();

    let dragStartX = 0;
    let dragStartY = 0;
    let startPanX = 0;
    let startPanY = 0;
    let moved = false;
    let gestureMode: 'none' | 'pan' | 'swipe' = 'none';
    let wasPinching = false;

    let pinchStartDist = 0;
    let pinchStartZoom = 1;
    let pinchStartPanX = 0;
    let pinchStartPanY = 0;
    let pinchStartMidX = 0;
    let pinchStartMidY = 0;

    let lastTapTime = 0;
    let lastTapX = 0;
    let lastTapY = 0;

    const getTwoPoints = () => {
      const vals = Array.from(pointers.values());
      return [vals[0], vals[1]] as const;
    };

    const startPinch = () => {
      const [a, b] = getTwoPoints();
      if (!a || !b) return;
      pinchStartDist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      pinchStartZoom = zoom;
      pinchStartPanX = panX;
      pinchStartPanY = panY;
      pinchStartMidX = (a.x + b.x) / 2;
      pinchStartMidY = (a.y + b.y) / 2;
      wasPinching = true;
      gestureMode = 'none';
      swipeOffset = 0;
      isInteracting = true;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;

      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      try {
        node.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic pointer events may not support capture.
      }

      if (pointers.size === 1) {
        dragStartX = event.clientX;
        dragStartY = event.clientY;
        startPanX = panX;
        startPanY = panY;
        moved = false;
        wasPinching = false;
        gestureMode = zoom > 1.01 ? 'pan' : 'none';
        isInteracting = true;
      } else if (pointers.size === 2) {
        startPinch();
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (pointers.size === 2) {
        const [a, b] = getTwoPoints();
        if (!a || !b) return;
        const dist = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        const nextZoom = clamp(pinchStartZoom * (dist / pinchStartDist), MIN_ZOOM, MAX_ZOOM);

        const rect = node.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const ox0 = pinchStartMidX - cx;
        const oy0 = pinchStartMidY - cy;
        const ox1 = midX - cx;
        const oy1 = midY - cy;
        const imgX = (ox0 - pinchStartPanX) / pinchStartZoom;
        const imgY = (oy0 - pinchStartPanY) / pinchStartZoom;

        const clamped = clampPan(ox1 - imgX * nextZoom, oy1 - imgY * nextZoom, nextZoom);
        zoom = nextZoom;
        panX = clamped.x;
        panY = clamped.y;
        return;
      }

      if (pointers.size === 1 && !wasPinching) {
        const dx = event.clientX - dragStartX;
        const dy = event.clientY - dragStartY;

        if (Math.hypot(dx, dy) > 6) {
          moved = true;
        }

        if (zoom > 1.01) {
          gestureMode = 'pan';
          const clamped = clampPan(startPanX + dx, startPanY + dy, zoom);
          panX = clamped.x;
          panY = clamped.y;
        } else if (
          gestureMode === 'swipe' ||
          (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15)
        ) {
          gestureMode = 'swipe';
          swipeOffset = reducedMotion ? 0 : clamp(dx * 0.52, -130, 130);
        }
      }
    };

    const endPointer = (event: PointerEvent, cancelled: boolean) => {
      if (!pointers.has(event.pointerId)) return;
      pointers.delete(event.pointerId);

      if (pointers.size === 1) {
        const remaining = Array.from(pointers.values())[0];
        if (remaining) {
          dragStartX = remaining.x;
          dragStartY = remaining.y;
          startPanX = panX;
          startPanY = panY;
        }
        return;
      }

      if (pointers.size === 0) {
        isInteracting = false;

        if (!cancelled && gestureMode === 'swipe') {
          const dx = event.clientX - dragStartX;
          swipeOffset = 0;
          if (Math.abs(dx) >= 48) {
            stepWorkspace(dx < 0 ? 1 : -1);
          }
        } else if (!cancelled && !moved && !wasPinching) {
          const now = Date.now();
          const nearPrev =
            now - lastTapTime < 320 &&
            Math.hypot(event.clientX - lastTapX, event.clientY - lastTapY) < 30;

          if (nearPrev) {
            lastTapTime = 0;
            if (zoom > 1.05) {
              resetTransform(true);
            } else {
              setZoomAtPoint(2, event.clientX, event.clientY);
            }
          } else {
            lastTapTime = now;
            lastTapX = event.clientX;
            lastTapY = event.clientY;
          }
        } else {
          swipeOffset = 0;
        }

        gestureMode = 'none';
        wasPinching = false;
      }
    };

    const onPointerUp = (event: PointerEvent) => endPointer(event, false);
    const onPointerCancel = (event: PointerEvent) => endPointer(event, true);

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      isInteracting = false;
      const factor = event.ctrlKey ? -event.deltaY * 0.01 : -event.deltaY * 0.0025;
      if (Math.abs(factor) < 0.002) return;
      setZoomAtPoint(zoom + factor, event.clientX, event.clientY);
    };

    node.addEventListener('pointerdown', onPointerDown);
    node.addEventListener('pointermove', onPointerMove);
    node.addEventListener('pointerup', onPointerUp);
    node.addEventListener('pointercancel', onPointerCancel);
    node.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      node.removeEventListener('pointerdown', onPointerDown);
      node.removeEventListener('pointermove', onPointerMove);
      node.removeEventListener('pointerup', onPointerUp);
      node.removeEventListener('pointercancel', onPointerCancel);
      node.removeEventListener('wheel', onWheel);
    };
  }

  let mediaTransform = $derived(
    `translate3d(${(panX + swipeOffset).toFixed(1)}px, ${panY.toFixed(1)}px, 0) scale(${zoom.toFixed(3)})`
  );
</script>

<dialog
  class="lightbox-dialog"
  bind:this={dialogEl}
  tabindex="-1"
  aria-labelledby="lightbox-title"
  onclose={handleDialogClose}
  onclick={handleBackdropClick}
>
  <div class="lightbox-shell">
    <div class="lightbox-bar">
      <div class="bar-title-group">
        {#if open}
          <img
            src={activeWorkspace.icon}
            alt=""
            class="bar-icon"
            width="26"
            height="26"
            aria-hidden="true"
          />
        {/if}
        <div class="bar-copy">
          <h2 id="lightbox-title" class="bar-title">{activeWorkspace.label}</h2>
          <span class="bar-sub">{activeWorkspace.headline}</span>
        </div>
      </div>

      <button
        type="button"
        class="icon-btn close-btn"
        aria-label="Close expanded screenshot"
        onclick={onClose}
      >
        <OsIcon name="close" size={18} />
      </button>
    </div>

    <div
      class={['canvas-viewport', isZoomed && 'is-zoomed', isInteracting && 'is-interacting']}
      bind:this={viewportEl}
      {@attach attachGestures}
    >
      <div
        class={['media-stage', isInteracting && 'no-transition']}
        bind:this={mediaEl}
        style:transform={mediaTransform}
      >
        {#if open}
          <img
            src={displayedSrc || activeWorkspace.screenshot}
            alt={activeWorkspace.screenshotAlt}
            width="2944"
            height="1840"
            decoding="async"
            draggable="false"
          />
        {/if}
      </div>
    </div>

    <div class="lightbox-controls">
      <div class="nav-group">
        <button
          type="button"
          class="ctrl-btn"
          aria-label="Previous screenshot"
          onclick={() => stepWorkspace(-1)}
        >
          <span class="chevron-left" aria-hidden="true">
            <OsIcon name="chevron" size={18} />
          </span>
        </button>

        <span class="slide-counter tabular-nums" aria-hidden="true">
          {activeIndex + 1} / {workspaces.length}
        </span>

        <button
          type="button"
          class="ctrl-btn"
          aria-label="Next screenshot"
          onclick={() => stepWorkspace(1)}
        >
          <span class="chevron-right" aria-hidden="true">
            <OsIcon name="chevron" size={18} />
          </span>
        </button>
      </div>

      <div class="zoom-group" role="group" aria-label="Zoom controls">
        <button
          type="button"
          class="ctrl-btn"
          aria-label="Zoom out"
          disabled={zoom <= MIN_ZOOM + 0.01}
          onclick={() => stepZoom(-ZOOM_STEP)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M5 12h14" />
          </svg>
        </button>

        <button
          type="button"
          class="ctrl-btn zoom-readout tabular-nums"
          aria-label={isZoomed ? 'Reset zoom to 100 percent' : 'Zoom in to 200 percent'}
          onclick={toggleQuickZoom}
        >
          {zoomPercent}%
        </button>

        <button
          type="button"
          class="ctrl-btn"
          aria-label="Zoom in"
          disabled={zoom >= MAX_ZOOM - 0.01}
          onclick={() => stepZoom(ZOOM_STEP)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>

        {#if isZoomed}
          <button
            type="button"
            class="ctrl-btn reset-btn"
            onclick={() => resetTransform(true)}
          >
            Reset
          </button>
        {/if}
      </div>

      <p class="controls-hint">
        {isZoomed ? 'Drag or arrow keys to pan' : 'Pinch, double-tap, or + / - to zoom'}
      </p>
    </div>

    <p class="sr-only" aria-live="polite">{statusText}</p>
  </div>
</dialog>

<style>
  .lightbox-dialog {
    width: min(1160px, calc(100vw - 24px));
    max-width: calc(100vw - 24px);
    height: min(840px, calc(100dvh - 24px));
    max-height: calc(100dvh - 24px);
    padding: 0;
    border: 1px solid rgba(255, 255, 255, 0.2);
    border-radius: var(--radius-lg);
    background: #101219;
    color: var(--ink-inverse);
    box-shadow: 0 36px 96px -20px rgba(8, 10, 18, 0.72);
    overflow: hidden;
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
    transition:
      opacity 220ms var(--ease-calm),
      transform 240ms var(--ease-calm);
  }

  @starting-style {
    .lightbox-dialog[open] {
      opacity: 0;
      transform: translate3d(0, 8px, 0) scale(0.988);
    }
  }

  .lightbox-dialog:focus,
  .lightbox-dialog:focus-visible {
    outline: none;
  }

  .lightbox-dialog::backdrop {
    background: radial-gradient(75% 65% at 50% 42%, #181d2c 0%, #090b12 100%);
    transition: opacity 220ms var(--ease-calm);
  }

  @starting-style {
    .lightbox-dialog[open]::backdrop {
      opacity: 0;
    }
  }

  .lightbox-shell {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    min-height: 0;
  }

  .lightbox-bar {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 12px 16px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
  }

  .bar-title-group {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }

  .bar-icon {
    width: 26px;
    height: 26px;
    flex-shrink: 0;
  }

  .bar-copy {
    display: flex;
    align-items: baseline;
    gap: 10px;
    min-width: 0;
    overflow: hidden;
  }

  .bar-title {
    font-family: var(--font-sans);
    font-size: var(--text-body);
    font-weight: 600;
    color: var(--ink-inverse);
    letter-spacing: -0.015em;
    flex-shrink: 0;
  }

  .bar-sub {
    font-size: var(--text-sm);
    color: rgba(255, 255, 255, 0.68);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    flex-shrink: 0;
    border: 0;
    border-radius: 12px;
    background: transparent;
    color: rgba(255, 255, 255, 0.74);
    transition:
      background-color var(--dur-fast) var(--ease-out),
      color var(--dur-fast) var(--ease-out),
      transform var(--dur-fast) var(--ease-out);
  }

  .icon-btn:hover {
    background: rgba(255, 255, 255, 0.11);
    color: var(--ink-inverse);
  }

  .icon-btn:active {
    transform: scale(0.93);
  }

  .canvas-viewport {
    flex: 1 1 auto;
    min-height: 0;
    container-type: size;
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    background: radial-gradient(75% 75% at 50% 45%, #191d29 0%, #0b0d13 100%);
    touch-action: none;
    user-select: none;
    cursor: zoom-in;
  }

  .canvas-viewport.is-zoomed {
    cursor: grab;
  }

  .canvas-viewport.is-zoomed.is-interacting {
    cursor: grabbing;
  }

  .media-stage {
    width: min(calc(100cqw - 24px), calc((100cqh - 24px) * 1.6));
    height: min(calc(100cqh - 24px), calc((100cqw - 24px) / 1.6));
    border-radius: 14px;
    overflow: hidden;
    background: #141a30;
    box-shadow:
      0 0 0 1px rgba(255, 255, 255, 0.12),
      0 24px 60px -16px rgba(0, 0, 0, 0.65);
    will-change: transform;
    transition: transform 220ms var(--ease-out);
  }

  .media-stage.no-transition {
    transition: none;
  }

  .media-stage img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    background: transparent;
    pointer-events: none;
    user-select: none;
    -webkit-user-drag: none;
  }

  .lightbox-controls {
    flex-shrink: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 16px;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    background: rgba(16, 18, 25, 0.96);
  }

  .nav-group,
  .zoom-group {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .ctrl-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 40px;
    min-height: 40px;
    padding: 0 10px;
    border: 1px solid rgba(255, 255, 255, 0.14);
    border-radius: var(--radius-pill);
    background: rgba(255, 255, 255, 0.08);
    color: var(--ink-inverse);
    font-size: var(--text-sm);
    font-weight: 600;
    transition:
      background-color var(--dur-fast) var(--ease-out),
      border-color var(--dur-fast) var(--ease-out),
      opacity var(--dur-fast) var(--ease-out);
  }

  .ctrl-btn:hover:not(:disabled) {
    background: rgba(255, 255, 255, 0.18);
    border-color: rgba(255, 255, 255, 0.3);
  }

  .ctrl-btn:disabled {
    opacity: 0.36;
    cursor: not-allowed;
  }

  .zoom-readout {
    min-width: 66px;
  }

  .reset-btn {
    padding: 0 14px;
  }

  .slide-counter {
    min-width: 46px;
    text-align: center;
    font-size: var(--text-sm);
    color: rgba(255, 255, 255, 0.78);
  }

  .chevron-left {
    display: inline-flex;
    transform: rotate(90deg);
  }

  .chevron-right {
    display: inline-flex;
    transform: rotate(-90deg);
  }

  .controls-hint {
    font-size: var(--text-sm);
    color: rgba(255, 255, 255, 0.64);
  }

  @media (max-width: 780px) {
    .lightbox-dialog {
      width: calc(100vw - 16px);
      max-width: calc(100vw - 16px);
      height: calc(100dvh - 16px);
      max-height: calc(100dvh - 16px);
      border-radius: 18px;
    }

    .bar-sub,
    .controls-hint {
      display: none;
    }

    .media-stage {
      width: min(calc(100cqw - 12px), calc((100cqh - 12px) * 1.6));
      height: min(calc(100cqh - 12px), calc((100cqw - 12px) / 1.6));
      border-radius: 10px;
    }
  }

  @media (max-height: 540px) {
    .lightbox-dialog {
      height: calc(100dvh - 12px);
      max-height: calc(100dvh - 12px);
      border-radius: 16px;
    }

    .lightbox-bar,
    .lightbox-controls {
      padding: 6px 12px;
    }

    .icon-btn,
    .ctrl-btn {
      min-width: 36px;
      min-height: 36px;
      height: 36px;
    }

    .icon-btn {
      width: 36px;
    }

    .controls-hint {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .lightbox-dialog,
    .lightbox-dialog::backdrop,
    .media-stage,
    .icon-btn,
    .ctrl-btn {
      transition: none;
    }

    .lightbox-dialog,
    .icon-btn:active {
      transform: none;
    }
  }
</style>
