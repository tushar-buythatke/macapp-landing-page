import { stageRelease } from './release-downloads.mjs';

function parseArgs(argv) {
  let sourceDir = process.env.RELEASE_SOURCE_DIR || '';
  let targetDir = 'public/downloads';
  let manifestPath = '.release-manifest.json';

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--source' && argv[i + 1]) {
      sourceDir = argv[++i];
    } else if (arg === '--target' && argv[i + 1]) {
      targetDir = argv[++i];
    } else if (arg === '--manifest' && argv[i + 1]) {
      manifestPath = argv[++i];
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node scripts/stage-release.mjs --source <release-dir> [--target public/downloads] [--manifest .release-manifest.json]'
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!sourceDir) {
    throw new Error(
      'Explicit --source <release-dir> (or RELEASE_SOURCE_DIR) is required for opt-in release staging.'
    );
  }

  return { sourceDir, targetDir, manifestPath };
}

try {
  const opts = parseArgs(process.argv.slice(2));
  const result = stageRelease(opts);
  console.log(`Staged 4 verified release files into ${result.targetDir}`);
  for (const [name, info] of Object.entries(result.manifest.files)) {
    console.log(`  ${name} <- ${info.sourceName} (${info.size} bytes, sha256:${info.sha256.slice(0, 12)}...)`);
  }
  if (result.excludedStorePkg) {
    console.log(`  Excluded Store PKG: ${result.excludedStorePkg}`);
  }
  if (result.manifestPath) {
    console.log(`Manifest written: ${result.manifestPath}`);
  }
} catch (err) {
  console.error(`Release staging failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}
