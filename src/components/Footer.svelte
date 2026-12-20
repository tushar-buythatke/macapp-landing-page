<script lang="ts">
  interface Props {
    onOpenDemo: () => void;
  }

  let { onOpenDemo }: Props = $props();
  const year = new Date().getFullYear();
</script>

<footer class="site-footer">
  <div class="container footer-inner">
    <p class="footer-note">Desktop shopping app for India · Preview release</p>

    <nav class="footer-nav" aria-label="Footer">
      <a href="#features">Explore app</a>
      <a href="#tour">Tour</a>
      <a href="#download">Platforms</a>
      <a href="#faq">FAQ</a>
      <button type="button" class="footer-link-btn" onclick={onOpenDemo}>Watch tour</button>
    </nav>

    <p class="footer-copy">© {year} Buyhatke</p>
  </div>
</footer>

<style>
  .site-footer {
    width: 100%;
    border-top: 1px solid var(--border-hairline);
    padding-block: clamp(1.25rem, 2.2vw, 1.65rem);
    background: var(--bg-canvas);
  }

  .footer-inner {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    align-items: center;
    gap: 12px 24px;
  }

  .footer-note {
    font-size: 13.5px;
    line-height: 1.45;
    color: var(--ink-muted);
  }

  .footer-nav {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 10px 22px;
  }

  .footer-nav a,
  .footer-link-btn {
    padding: 0;
    border: 0;
    background: transparent;
    font-size: 13.5px;
    font-weight: 500;
    line-height: 1.45;
    color: var(--ink-secondary);
    text-decoration: none;
    transition: color var(--dur-fast) var(--ease-out);
  }

  .footer-nav a:hover,
  .footer-link-btn:hover {
    color: var(--ink-primary);
  }

  .footer-copy {
    justify-self: end;
    font-size: 13.5px;
    line-height: 1.45;
    color: var(--ink-muted);
    white-space: nowrap;
  }

  @media (max-width: 980px) {
    .footer-inner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px 20px;
    }

    .footer-nav {
      justify-content: flex-start;
    }

    .footer-copy {
      justify-self: auto;
    }
  }

  @media (max-width: 640px) {
    .footer-inner {
      flex-direction: column;
      align-items: flex-start;
      gap: 10px;
    }

    .footer-nav {
      order: -1;
      gap: 8px 18px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .footer-nav a,
    .footer-link-btn {
      transition: none;
    }
  }
</style>
