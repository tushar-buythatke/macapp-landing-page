# Buyhatke Desktop Landing Page

## Local development

```bash
npm ci
npm run dev
npm run check
npm run test:release
npm run build
npm run preview
```

Rebuild with `npm run build` after changes when testing with a static preview server. For LAN testing, bind `npm run preview` to the Wi-Fi address and keep `npm run dev` on `localhost`.

## Media and loading behavior

- The hero renders `/media/home.webp` immediately as the high-priority poster and crossfades into the muted 48 fps tour (`/media/tour.mp4` on high-DPI desktop, `/media/tour-mobile.mp4` on 1x desktop and phones) after first paint. Under `prefers-reduced-motion: reduce`, Save-Data, or 2G links, video bytes stay deferred until explicit interaction.
- The favicon uses `/media/BuyhatkeMark-64.png` and the hero mark uses crisp `/media/BuyhatkeMark-132.webp` / `BuyhatkeMark-198.webp` derivatives (with `BuyhatkeMark-132.png` fallback), keeping `/media/BuyhatkeMark.png` untouched.
- Keep chapter timestamps in `src/lib/content.ts` aligned with both MP4 files.
- `DemoDialog` defers attaching its video stream until Watch tour hover/focus or open, reusing the active viewport variant from browser cache with continuous playback and play/pause sync.
- Below-fold Retina captures in `FeatureGallery` (`EditorialScene` alternating scenes using `public/media/*.webp` and `*-dark.webp`) and `ScreenshotLightbox` load lazily per scene as the visitor scrolls into `#features` or interacts with the shared Light/Dark preview control or scene view cues.

## Download packaging and verified Vercel release path

`vite.config.ts` delegates download validation to `scripts/release-downloads.mjs`. It inspects `public/downloads/` strictly with `lstat` (rejecting symlinks, subdirectories, 0-byte files, Mac App Store `.pkg` files, and any unknown or extra files) and exposes real byte sizes for the exact four public filenames:

- `Buyhatke-Mac.dmg` (mapped from `Buyhatke-Unlocked-Web-Mac-*.dmg` or `Buyhatke-Mac-*.dmg`; non-notarized preview)
- `Buyhatke-Windows.exe` (mapped from `Buyhatke-Windows-*.exe`; unsigned preview)
- `Buyhatke-Linux-x64.tar.gz` (mapped from `Buyhatke-Linux-*-x64.tar.gz`)
- `Buyhatke-Linux-arm64.tar.gz` (mapped from `Buyhatke-Linux-*-arm64.tar.gz`)

Mac App Store packages (`Buyhatke-Mac-Store-*.pkg`) and `README.txt` release notes in the source directory are explicitly excluded during staging and rejected if ever placed in `public/downloads/`.

### Safe default Vercel deployment (no bundled installers)

`.vercelignore` excludes `public/downloads/` and `.release-manifest.json`, and `PUBLISH_DOWNLOADS` is unset by default:

- `vite.config.ts` builds with `__PACKAGES__ = {}`.
- The UI renders zero `/downloads/*` links: the navbar and hero point to `#download`, and every platform row displays `Coming soon`.
- If `VERCEL=1` detects files in `public/downloads/` while `PUBLISH_DOWNLOADS !== '1'`, the build fails closed.
- If `VERCEL=1` has `PUBLISH_DOWNLOADS=1` without all four packages passing SHA-256 verification against `.release-manifest.json` (produced by `npm run stage:release`) or `RELEASE_SOURCE_DIR`, the build fails closed. Nonzero files alone are never trusted for Vercel release downloads.

### Opt-in reproducible release staging and Vercel release build

Given an explicit local release folder containing the approved versioned desktop installers and `SHA256SUMS` (for example `~/Downloads/Buyhatke-Desktop-2026-12-20`):

1. Stage and verify SHA-256 checksums into `public/downloads/` and `.release-manifest.json`:

   ```bash
   npm run stage:release -- --source /path/to/Buyhatke-Desktop-YYYY-MM-DD
   ```

   Staging verifies `SHA256SUMS`, rejects missing/mismatched/extra/symlink assets, skips `Buyhatke-Mac-Store-*.pkg`, copies the exact four public filenames atomically, and re-verifies every staged copy's SHA-256.

2. Build with Vercel release validation enabled:

   ```bash
   VERCEL=1 PUBLISH_DOWNLOADS=1 npm run build
   ```

   Alternatively, in CI where binaries are fetched directly into `public/downloads/`, set `RELEASE_SOURCE_DIR=/path/to/verified-release-dir` alongside `VERCEL=1 PUBLISH_DOWNLOADS=1 npm run build`.

3. Deploy the verified build output (e.g., `vercel build --prod` + `vercel deploy --prebuilt --prod` when `.vercelignore` excludes `public/downloads/`).

4. Verify after deploy that each `/downloads/*` URL returns HTTP `200` with `Content-Disposition: attachment` (configured in `vercel.json`) and matches `SHA256SUMS`.

### Automated staging test

Run `npm run test:release` to execute the isolated temp-directory fixture test (`scripts/test-release-staging.mjs`), which covers valid staging, Store PKG exclusion, missing/mismatched/extra/symlink rejection, tampered-file rejection, and Vercel guard enforcement without touching `public/downloads/` or `~/Downloads`.
