interface NetworkInformationLike extends EventTarget {
  saveData?: boolean;
  effectiveType?: string;
}

const COMPACT_VIDEO_WIDTH = 1440;

export function isConstrainedNetwork(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  if (!conn) return false;
  if (conn.saveData === true) return true;
  const effective = (conn.effectiveType ?? '').toLowerCase();
  return effective === 'slow-2g' || effective === '2g';
}

export function observeConstrainedNetwork(onChange: (constrained: boolean) => void): () => void {
  if (typeof navigator === 'undefined') {
    onChange(false);
    return () => {};
  }

  const conn = (navigator as Navigator & { connection?: NetworkInformationLike }).connection;
  const sync = () => onChange(isConstrainedNetwork());
  sync();

  if (!conn?.addEventListener) {
    return () => {};
  }

  conn.addEventListener('change', sync);
  return () => conn.removeEventListener('change', sync);
}

// Reuse the 1440px variant when rendered physical pixels fit; serve full 2560px on Retina desktop.
export function selectTourVideoSrc(): string {
  if (typeof window === 'undefined') return '/media/tour-mobile.mp4';
  if (isConstrainedNetwork()) return '/media/tour-mobile.mp4';

  const vw = window.innerWidth || 0;
  const vh = window.innerHeight || 0;
  const shortSide = Math.min(vw, vh);
  const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;

  // Keep phones on the 1440px variant across both portrait and landscape to avoid rotation re-fetches.
  if (shortSide <= 540 || (shortSide <= 720 && isCoarse)) {
    return '/media/tour-mobile.mp4';
  }

  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const maxExpandedWidth = Math.min(1040, Math.max(0, vw - 28), Math.max(0, (vh - 114) * 1.6));
  const neededPhysicalWidth = maxExpandedWidth * dpr;

  return neededPhysicalWidth > COMPACT_VIDEO_WIDTH ? '/media/tour.mp4' : '/media/tour-mobile.mp4';
}

export function observeTourVideoSrc(onChange: (src: string) => void): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  let current = selectTourVideoSrc();
  onChange(current);

  const sync = () => {
    const next = selectTourVideoSrc();
    if (next !== current) {
      current = next;
      onChange(next);
    }
  };

  window.addEventListener('resize', sync, { passive: true });
  window.addEventListener('orientationchange', sync, { passive: true });
  const stopConn = observeConstrainedNetwork(sync);

  return () => {
    window.removeEventListener('resize', sync);
    window.removeEventListener('orientationchange', sync);
    stopConn();
  };
}
