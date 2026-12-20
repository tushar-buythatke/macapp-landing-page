import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  PUBLIC_PACKAGES,
  resolveBuildPackages,
  stageRelease
} from './release-downloads.mjs';

function sha(text) {
  return createHash('sha256').update(text).digest('hex');
}

function createValidFixture(rootDir, { includeStorePkg = true } = {}) {
  const sourceDir = join(rootDir, 'release-source');
  mkdirSync(sourceDir, { recursive: true });

  const entries = [
    ['Buyhatke-Unlocked-Web-Mac-18.dmg', 'mac-dmg-fixture-payload-bytes'],
    ['Buyhatke-Windows-0.3.5.exe', 'win-exe-fixture-payload-bytes'],
    ['Buyhatke-Linux-0.3.5-x64.tar.gz', 'linux-x64-fixture-payload-bytes'],
    ['Buyhatke-Linux-0.3.5-arm64.tar.gz', 'linux-arm64-fixture-payload-bytes']
  ];
  if (includeStorePkg) {
    entries.push(['Buyhatke-Mac-Store-1.0-18.pkg', 'mac-app-store-pkg-never-ship']);
  }

  const sumLines = [];
  for (const [name, body] of entries) {
    writeFileSync(join(sourceDir, name), body, 'utf8');
    sumLines.push(`${sha(body)}  ${name}`);
  }
  writeFileSync(join(sourceDir, 'SHA256SUMS'), `${sumLines.join('\n')}\n`, 'utf8');
  writeFileSync(join(sourceDir, 'README.txt'), 'Release notes metadata (never published)\n', 'utf8');
  return sourceDir;
}

const workRoot = mkdtempSync(join(tmpdir(), 'buyhatke-release-test-'));

try {
  // 1. Valid versioned release directory with Store PKG excluded + Vercel verified build passes.
  {
    const caseDir = join(workRoot, 'valid');
    const sourceDir = createValidFixture(caseDir, { includeStorePkg: true });
    const targetDir = join(caseDir, 'downloads');
    const manifestPath = join(caseDir, '.release-manifest.json');

    // Pre-seed stale extra + Store PKG in targetDir to verify clean atomic replacement.
    mkdirSync(targetDir, { recursive: true });
    writeFileSync(join(targetDir, 'stale.txt'), 'old');
    writeFileSync(join(targetDir, 'Buyhatke-Mac-Store-1.0-18.pkg'), 'should-be-removed');

    const staged = stageRelease({ sourceDir, targetDir, manifestPath });
    const stagedNames = readdirSync(targetDir).sort();
    assert.deepEqual(
      stagedNames,
      PUBLIC_PACKAGES.map((p) => p.publicName).sort(),
      'Only the exact four public filenames should exist in targetDir'
    );
    assert.equal(staged.excludedStorePkg, 'Buyhatke-Mac-Store-1.0-18.pkg');
    assert.equal(existsSync(join(targetDir, 'Buyhatke-Mac-Store-1.0-18.pkg')), false);
    assert.equal(existsSync(join(targetDir, 'README.txt')), false);

    // Vercel release build succeeds with verified manifest.
    const vercelPkgs = resolveBuildPackages({
      downloadsDir: targetDir,
      isVercel: true,
      publishDownloads: true,
      manifestPath
    });
    assert.equal(Object.keys(vercelPkgs).length, 4);
    assert.equal(vercelPkgs['Buyhatke-Mac.dmg'].size, 'mac-dmg-fixture-payload-bytes'.length);

    // Vercel release build also succeeds when verifying directly against RELEASE_SOURCE_DIR.
    const directSourcePkgs = resolveBuildPackages({
      downloadsDir: targetDir,
      isVercel: true,
      publishDownloads: true,
      releaseSourceDir: sourceDir
    });
    assert.equal(Object.keys(directSourcePkgs).length, 4);

    // Vercel build WITHOUT PUBLISH_DOWNLOADS fails closed if packages exist.
    assert.throws(
      () =>
        resolveBuildPackages({
          downloadsDir: targetDir,
          isVercel: true,
          publishDownloads: false,
          manifestPath
        }),
      /PUBLISH_DOWNLOADS/
    );

    // Vercel build WITH PUBLISH_DOWNLOADS=1 fails when no manifest or source dir is provided.
    assert.throws(
      () =>
        resolveBuildPackages({
          downloadsDir: targetDir,
          isVercel: true,
          publishDownloads: true
        }),
      /SHA-256 verification/
    );

    // Tampering with a staged file causes Vercel build to fail checksum check.
    writeFileSync(join(targetDir, 'Buyhatke-Windows.exe'), 'tampered-nonzero-payload');
    assert.throws(
      () =>
        resolveBuildPackages({
          downloadsDir: targetDir,
          isVercel: true,
          publishDownloads: true,
          manifestPath
        }),
      /SHA-256 verification failed/
    );
  }

  // 2. Vercel build with empty/missing downloads and PUBLISH_DOWNLOADS unset returns safe empty map.
  {
    const emptyDir = join(workRoot, 'missing-downloads');
    const pkgs = resolveBuildPackages({
      downloadsDir: emptyDir,
      isVercel: true,
      publishDownloads: false
    });
    assert.deepEqual(pkgs, {});

    assert.throws(
      () =>
        resolveBuildPackages({
          downloadsDir: emptyDir,
          isVercel: true,
          publishDownloads: true
        }),
      /requires all four verified packages/
    );
  }

  // 3. Reject missing required desktop asset.
  {
    const caseDir = join(workRoot, 'missing-asset');
    const sourceDir = createValidFixture(caseDir);
    rmSync(join(sourceDir, 'Buyhatke-Linux-0.3.5-arm64.tar.gz'));
    assert.throws(
      () => stageRelease({ sourceDir, targetDir: join(caseDir, 'out') }),
      /Missing required desktop release asset/
    );
  }

  // 4. Reject mismatched SHA-256 in source dir without modifying target dir.
  {
    const caseDir = join(workRoot, 'mismatch');
    const sourceDir = createValidFixture(caseDir);
    writeFileSync(join(sourceDir, 'Buyhatke-Unlocked-Web-Mac-18.dmg'), 'corrupted-dmg-bytes');
    const targetDir = join(caseDir, 'out');
    assert.throws(
      () => stageRelease({ sourceDir, targetDir }),
      /SHA-256 mismatch/
    );
    assert.equal(existsSync(targetDir), false);
  }

  // 5. Reject extra unexpected asset in source dir.
  {
    const caseDir = join(workRoot, 'extra');
    const sourceDir = createValidFixture(caseDir);
    writeFileSync(join(sourceDir, 'extra-notes.txt'), 'unexpected');
    assert.throws(
      () => stageRelease({ sourceDir, targetDir: join(caseDir, 'out') }),
      /Unexpected extra asset/
    );
  }

  // 6. Reject symlink asset in source dir.
  {
    const caseDir = join(workRoot, 'symlink-source');
    const sourceDir = createValidFixture(caseDir);
    const outsideFile = join(caseDir, 'outside.exe');
    writeFileSync(outsideFile, 'win-exe-fixture-payload-bytes');
    rmSync(join(sourceDir, 'Buyhatke-Windows-0.3.5.exe'));
    symlinkSync(outsideFile, join(sourceDir, 'Buyhatke-Windows-0.3.5.exe'));
    assert.throws(
      () => stageRelease({ sourceDir, targetDir: join(caseDir, 'out') }),
      /Symlink asset rejected/
    );
  }

  // 7. Reject Store PKG, unknown file, empty file, or symlink placed in public/downloads (even locally).
  {
    const localDir = join(workRoot, 'local-reject');
    mkdirSync(localDir, { recursive: true });
    writeFileSync(join(localDir, 'Buyhatke-Mac.dmg'), 'valid-dmg');
    writeFileSync(join(localDir, 'Buyhatke-Mac-Store-1.0-18.pkg'), 'store-pkg');
    assert.throws(
      () => resolveBuildPackages({ downloadsDir: localDir }),
      /Store PKG must never be placed/
    );

    rmSync(join(localDir, 'Buyhatke-Mac-Store-1.0-18.pkg'));
    writeFileSync(join(localDir, 'unknown.zip'), 'extra');
    assert.throws(
      () => resolveBuildPackages({ downloadsDir: localDir }),
      /Unknown or unapproved file/
    );

    rmSync(join(localDir, 'unknown.zip'));
    writeFileSync(join(localDir, 'README.txt'), 'metadata must not be in downloads');
    assert.throws(
      () => resolveBuildPackages({ downloadsDir: localDir }),
      /Unknown or unapproved file/
    );

    rmSync(join(localDir, 'README.txt'));
    writeFileSync(join(localDir, 'Buyhatke-Windows.exe'), '');
    assert.throws(
      () => resolveBuildPackages({ downloadsDir: localDir }),
      /Empty package rejected/
    );

    rmSync(join(localDir, 'Buyhatke-Windows.exe'));
    const realWin = join(workRoot, 'real-win.exe');
    writeFileSync(realWin, 'win-bytes');
    symlinkSync(realWin, join(localDir, 'Buyhatke-Windows.exe'));
    assert.throws(
      () => resolveBuildPackages({ downloadsDir: localDir }),
      /Symlink rejected/
    );
  }

  console.log('PASS: all 7 isolated release staging & Vite verification suites passed.');
} finally {
  rmSync(workRoot, { recursive: true, force: true });
}
