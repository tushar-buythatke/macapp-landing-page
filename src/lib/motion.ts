export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function observeReducedMotion(callback: (reduced: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  callback(mq.matches);

  const handler = (event: MediaQueryListEvent) => callback(event.matches);
  mq.addEventListener('change', handler);
  return () => mq.removeEventListener('change', handler);
}

export function reveal(delay = 0) {
  return (node: HTMLElement) => {
    if (delay) {
      node.style.setProperty('--reveal-delay', `${delay}ms`);
    }

    if (
      typeof window === 'undefined' ||
      prefersReducedMotion() ||
      !('IntersectionObserver' in window)
    ) {
      node.dataset.reveal = 'visible';
      return;
    }

    const rect = node.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.98) {
      node.dataset.reveal = 'visible';
      return;
    }

    node.dataset.reveal = 'pending';

    const show = () => {
      node.dataset.reveal = 'visible';
      observer.disconnect();
      window.removeEventListener('hashchange', onHashChange);
    };

    const onHashChange = () => {
      show();
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < window.innerHeight) {
            show();
            break;
          }
        }
      },
      {
        threshold: 0.01,
        rootMargin: '0px 0px 8% 0px'
      }
    );

    observer.observe(node);
    window.addEventListener('hashchange', onHashChange);

    return () => {
      observer.disconnect();
      window.removeEventListener('hashchange', onHashChange);
    };
  };
}
