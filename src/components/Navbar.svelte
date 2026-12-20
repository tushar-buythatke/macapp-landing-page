<script lang="ts">
  import type { ResolvedDownloadOption } from '../lib/platform';

  interface Props {
    activeDownload: ResolvedDownloadOption | null;
    isMobile: boolean;
    hasDownloads: boolean;
  }

  let { activeDownload, isMobile, hasDownloads }: Props = $props();
  let scrolled = $state(false);
  let canDirectDownload = $derived(!isMobile && Boolean(activeDownload?.available));

  $effect(() => {
    const onScroll = () => {
      scrolled = window.scrollY > 24;
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  });
</script>

<header class={['site-nav', scrolled && 'scrolled']}>
  <div class="bar">
    <a class="brand" href="#top" aria-label="Buyhatke home">
      <img
        src="/media/BuyhatkeWordmark.png"
        alt="Buyhatke"
        width="105"
        height="22"
        fetchpriority="high"
      />
    </a>
    <nav aria-label="Primary">
      <a href="#tour">Tour</a>
      <a href="#features">Features</a>
      <a href="#download">Platforms</a>
      <a href="#faq">FAQ</a>
    </nav>
    {#if canDirectDownload && activeDownload}
      <a class="download" href={activeDownload.href} download={activeDownload.filename}>Download</a>
    {:else if hasDownloads}
      <a class="download" href="#download">Download</a>
    {:else}
      <a class="download" href="#download">Platforms</a>
    {/if}
  </div>
</header>

<style>
  .site-nav {
    position: fixed;
    inset: 0 0 auto;
    z-index: 60;
    border-bottom: 1px solid transparent;
    transition:
      background-color 0.3s var(--ease-out),
      border-color 0.3s var(--ease-out);
  }

  .site-nav.scrolled {
    background: rgb(250 251 255 / 0.88);
    border-bottom-color: rgb(16 18 36 / 0.06);
    backdrop-filter: blur(18px) saturate(1.35);
    -webkit-backdrop-filter: blur(18px) saturate(1.35);
  }

  .bar,
  nav {
    display: flex;
    align-items: center;
  }

  .bar {
    height: 66px;
    margin: auto;
    width: min(92%, 1360px);
    gap: clamp(26px, 4vw, 62px);
  }

  .brand {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
  }

  .brand img {
    height: 22px;
    width: auto;
    object-fit: contain;
  }

  nav {
    gap: clamp(20px, 2.7vw, 40px);
  }

  a {
    font-size: 14px;
    font-weight: 500;
    text-decoration: none;
    color: #101224;
    transition:
      color 0.24s var(--ease-out),
      background-color 0.24s var(--ease-out);
  }

  nav a:hover {
    text-decoration: underline;
    text-underline-offset: 5px;
  }

  .download {
    margin-left: auto;
    border-radius: 36px;
    padding: 8px 18px;
    color: #ffffff;
    background: #0b0c13;
  }

  .download:hover {
    background: #332eaa;
  }

  @media (max-width: 680px) {
    .bar {
      height: 58px;
      gap: 16px;
    }

    .brand img {
      height: 19px;
    }

    nav a:not(:nth-child(2)) {
      display: none;
    }

    .download {
      font-size: 13.5px;
      min-height: 36px;
      display: inline-flex;
      align-items: center;
      padding: 0 15px;
    }
  }

  @media (max-height: 520px) {
    .bar {
      height: 50px;
      gap: 20px;
    }

    .brand img {
      height: 19px;
    }

    .download {
      font-size: 13px;
      padding: 6px 14px;
    }
  }

  @media (max-width: 370px) {
    nav {
      display: none;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .site-nav,
    a {
      transition: none;
    }
  }
</style>
