<script lang="ts">
  import {
    HAS_ANY_DOWNLOADS,
    detectPlatformSync,
    getDownloadById,
    refinePlatformDetection,
    type DetectedPlatform
  } from './lib/platform';
  import { isConstrainedNetwork } from './lib/network';
  import Navbar from './components/Navbar.svelte';
  import Hero from './components/Hero.svelte';
  import FeatureGallery from './components/FeatureGallery.svelte';
  import DownloadSection from './components/DownloadSection.svelte';
  import FaqSection from './components/FaqSection.svelte';
  import Footer from './components/Footer.svelte';
  import DemoDialog from './components/DemoDialog.svelte';

  const initialReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let detected = $state<DetectedPlatform>(detectPlatformSync());
  let demoOpen = $state(false);
  let demoWarmed = $state(false);
  let demoInitialTime = $state(0);
  let demoInitialPlaying = $state(!initialReduced);
  let heroSyncTime = $state(0);
  let heroSyncPlaying = $state(!initialReduced);
  let heroSyncToken = $state(0);

  let activeDownload = $derived(getDownloadById(detected.id));

  $effect(() => {
    let active = true;
    refinePlatformDetection(detected).then((refined) => {
      if (active && (refined.id !== detected.id || refined.isMobile !== detected.isMobile)) {
        detected = refined;
      }
    });
    return () => {
      active = false;
    };
  });

  function warmDemo() {
    if (isConstrainedNetwork()) return;
    demoWarmed = true;
  }

  function openDemoAt(time = 0, shouldPlay = heroSyncPlaying) {
    demoWarmed = true;
    demoInitialTime = time;
    demoInitialPlaying = shouldPlay;
    demoOpen = true;
  }

  function closeDemo(result?: { time: number; playing: boolean }) {
    if (result && Number.isFinite(result.time)) {
      heroSyncTime = result.time;
      heroSyncPlaying = result.playing;
      heroSyncToken += 1;
    }
    demoOpen = false;
  }
</script>

<a class="skip-link" href="#main-content">Skip to content</a>

<Navbar
  {activeDownload}
  isMobile={detected.isMobile}
  hasDownloads={HAS_ANY_DOWNLOADS}
/>

<main id="main-content">
  <Hero
    {activeDownload}
    isMobile={detected.isMobile}
    hasDownloads={HAS_ANY_DOWNLOADS}
    dialogOpen={demoOpen}
    syncTime={heroSyncTime}
    syncPlaying={heroSyncPlaying}
    syncToken={heroSyncToken}
    onWarmDemo={warmDemo}
    onExpandDemo={openDemoAt}
  />
  <FeatureGallery />
  <DownloadSection
    {activeDownload}
    isMobile={detected.isMobile}
    hasDownloads={HAS_ANY_DOWNLOADS}
  />
  <FaqSection />
</main>

<Footer onOpenDemo={() => openDemoAt(heroSyncTime, heroSyncPlaying)} />

<DemoDialog
  open={demoOpen}
  warm={demoWarmed}
  initialTime={demoInitialTime}
  initialPlaying={demoInitialPlaying}
  onClose={closeDemo}
/>
