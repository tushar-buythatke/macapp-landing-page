import { createHash } from 'node:crypto';
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

export const PUBLIC_PACKAGES = [
  {
    publicName: 'Buyhatke-Mac.dmg',
    matchSource: (name) => /^Buyhatke-(?:Unlocked-Web-Mac|Mac)-[A-Za-z0-9._-]+\.dmg$/.test(name)
  },
  {
    publicName: 'Buyhatke-Windows.exe',
    matchSource: (name) => /^Buyhatke-Windows-[A-Za-z0-9._-]+\.exe$/.test(name)
  },
  {
    publicName: 'Buyhatke-Linux-x64.tar.gz',
    matchSource: (name) => /^Buyhatke-Linux-[A-Za-z0-9._-]+-x64\.tar\.gz$/.test(name)
  },
  {
    publicName: 'Buyhatke-Linux-arm64.tar.gz',
    matchSource: (name) => /^Buyhatke-Linux-[A-Za-z0-9._-]+-arm64\.tar\.gz$/.test(name)
  }
];

export const PUBLIC_PACKAGE_NAMES = new Set(PUBLIC_PACKAGES.map((pkg) => pkg.publicName));
export const STORE_PKG_RE = /^Buyhatke-Mac-Store-[A-Za-z0-9._-]+\.pkg$/;
const IGNORED_SOURCE_META = new Set(['SHA256SUMS', 'README.txt']);
const SHA256_LINE_RE = /^([a-fA-F0-9]{64})[ \t]+\*?(.+)$/;

export function sha256File(filePath) {
  const stat = lstatSync(filePath);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error(`Refusing non-regular file or symlink: ${filePath}`);
  }
  const hash = createHash('sha256');
  hash.update(readFileSync(filePath));
  return hash.digest('hex');
}

export function parseSha256Sums(content) {
  const map = new Map();
  const lines = content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i].trim();
    if (!raw) continue;

    const match = SHA256_LINE_RE.exec(raw);
    if (!match) {
      throw new Error(`Invalid SHA256SUMS entry on line ${i + 1}: ${raw}`);
    }

    const hash = match[1].toLowerCase();
    const filename = match[2].trim();
    if (
      !filename ||
      filename.includes('/') ||
      filename.includes('\\') ||
      filename === '.' ||
      filename === '..'
    ) {
      throw new Error(`Unsafe filename in SHA256SUMS on line ${i + 1}: ${filename}`);
    }
    if (map.has(filename)) {
      throw new Error(`Duplicate SHA256SUMS entry for ${filename}`);
    }
    map.set(filename, hash);
  }

  if (map.size === 0) {
    throw new Error('SHA256SUMS contains no checksum entries.');
  }

  return map;
}

function assertRealDirectory(dirPath, label) {
  if (!existsSync(dirPath)) {
    throw new Error(`${label} does not exist: ${dirPath}`);
  }
  const stat = lstatSync(dirPath);
  if (stat.isSymbolicLink()) {
    throw new Error(`${label} must not be a symlink: ${dirPath}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`${label} is not a directory: ${dirPath}`);
  }
}

export function verifyReleaseSource(sourceDir) {
  const resolvedSource = resolve(sourceDir);
  assertRealDirectory(resolvedSource, 'Release source directory');

  const sumsPath = join(resolvedSource, 'SHA256SUMS');
  if (!existsSync(sumsPath)) {
    throw new Error(`Missing SHA256SUMS in release directory: ${resolvedSource}`);
  }
  const sumsStat = lstatSync(sumsPath);
  if (sumsStat.isSymbolicLink() || !sumsStat.isFile()) {
    throw new Error(`SHA256SUMS must be a regular file (not a symlink): ${sumsPath}`);
  }

  const checksums = parseSha256Sums(readFileSync(sumsPath, 'utf8'));
  const entries = readdirSync(resolvedSource);

  const matched = new Map();
  let excludedStorePkg = null;

  for (const name of entries) {
    if (name === 'SHA256SUMS') continue;

    const fullPath = join(resolvedSource, name);
    const stat = lstatSync(fullPath);
    if (stat.isSymbolicLink()) {
      throw new Error(`Symlink asset rejected in release directory: ${name}`);
    }
    if (!stat.isFile()) {
      throw new Error(`Non-file asset rejected in release directory: ${name}`);
    }

    if (IGNORED_SOURCE_META.has(name)) {
      continue;
    }

    if (STORE_PKG_RE.test(name)) {
      if (excludedStorePkg) {
        throw new Error(`Unexpected extra Store PKG in release directory: ${name}`);
      }
      excludedStorePkg = name;
      continue;
    }

    if (name.toLowerCase().endsWith('.pkg')) {
      throw new Error(`PKG installer rejected in release directory: ${name}`);
    }

    const pkgDef = PUBLIC_PACKAGES.find((def) => def.matchSource(name));
    if (!pkgDef) {
      throw new Error(`Unexpected extra asset in release directory: ${name}`);
    }
    if (matched.has(pkgDef.publicName)) {
      throw new Error(
        `Duplicate source asset for ${pkgDef.publicName}: ${matched.get(pkgDef.publicName).sourceName} and ${name}`
      );
    }
    if (stat.size <= 0) {
      throw new Error(`Empty asset rejected in release directory: ${name}`);
    }

    matched.set(pkgDef.publicName, {
      publicName: pkgDef.publicName,
      sourceName: name,
      sourcePath: fullPath,
      size: stat.size
    });
  }

  for (const def of PUBLIC_PACKAGES) {
    if (!matched.has(def.publicName)) {
      throw new Error(`Missing required desktop release asset for ${def.publicName}`);
    }
  }

  const allowedSumNames = new Set(Array.from(matched.values()).map((item) => item.sourceName));
  if (excludedStorePkg) {
    allowedSumNames.add(excludedStorePkg);
  }
  for (const sumName of checksums.keys()) {
    if (!allowedSumNames.has(sumName)) {
      throw new Error(`SHA256SUMS references missing or unapproved file: ${sumName}`);
    }
  }

  const verifiedFiles = {};
  for (const def of PUBLIC_PACKAGES) {
    const item = matched.get(def.publicName);
    const expectedSha = checksums.get(item.sourceName);
    if (!expectedSha) {
      throw new Error(`Missing SHA256SUMS entry for ${item.sourceName}`);
    }

    const actualSha = sha256File(item.sourcePath);
    if (actualSha !== expectedSha) {
      throw new Error(
        `SHA-256 mismatch for ${item.sourceName}: expected ${expectedSha}, got ${actualSha}`
      );
    }

    verifiedFiles[def.publicName] = {
      sourceName: item.sourceName,
      sourcePath: item.sourcePath,
      sha256: actualSha,
      size: item.size
    };
  }

  return {
    sourceDir: resolvedSource,
    excludedStorePkg,
    files: verifiedFiles
  };
}

export function stageRelease({ sourceDir, targetDir, manifestPath }) {
  const verified = verifyReleaseSource(sourceDir);
  const resolvedTarget = resolve(targetDir);
  const resolvedManifest = manifestPath ? resolve(manifestPath) : null;

  if (existsSync(resolvedTarget)) {
    const stat = lstatSync(resolvedTarget);
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new Error(`Target staging path must be a real directory: ${resolvedTarget}`);
    }
  }

  mkdirSync(dirname(resolvedTarget), { recursive: true });
  const tempDir = join(
    dirname(resolvedTarget),
    `.${basename(resolvedTarget)}-stage-${process.pid}-${Date.now()}`
  );

  mkdirSync(tempDir, { recursive: true });
  try {
    for (const def of PUBLIC_PACKAGES) {
      const info = verified.files[def.publicName];
      const tempFile = join(tempDir, def.publicName);
      copyFileSync(info.sourcePath, tempFile);
      const copiedSha = sha256File(tempFile);
      if (copiedSha !== info.sha256) {
        throw new Error(`Staged copy checksum mismatch for ${def.publicName}`);
      }
    }

    if (existsSync(resolvedTarget)) {
      for (const existing of readdirSync(resolvedTarget)) {
        rmSync(join(resolvedTarget, existing), { recursive: true, force: true });
      }
    } else {
      mkdirSync(resolvedTarget, { recursive: true });
    }

    for (const def of PUBLIC_PACKAGES) {
      renameSync(join(tempDir, def.publicName), join(resolvedTarget, def.publicName));
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }

  const manifest = {
    schemaVersion: 1,
    files: Object.fromEntries(
      PUBLIC_PACKAGES.map((def) => {
        const info = verified.files[def.publicName];
        return [
          def.publicName,
          {
            sourceName: info.sourceName,
            sha256: info.sha256,
            size: info.size
          }
        ];
      })
    )
  };

  if (resolvedManifest) {
    mkdirSync(dirname(resolvedManifest), { recursive: true });
    const tempManifest = `${resolvedManifest}.${process.pid}.${Date.now()}.tmp`;
    writeFileSync(tempManifest, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    renameSync(tempManifest, resolvedManifest);
  }

  return {
    targetDir: resolvedTarget,
    manifestPath: resolvedManifest,
    excludedStorePkg: verified.excludedStorePkg,
    manifest
  };
}

function inspectDownloadsDir(downloadsDir) {
  if (!existsSync(downloadsDir)) {
    return {};
  }

  const dirStat = lstatSync(downloadsDir);
  if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) {
    throw new Error(`Downloads directory must be a real directory (not a symlink): ${downloadsDir}`);
  }

  const entries = readdirSync(downloadsDir);
  const found = {};

  for (const name of entries) {
    const fullPath = join(downloadsDir, name);
    const stat = lstatSync(fullPath);

    if (stat.isSymbolicLink()) {
      throw new Error(`Symlink rejected in downloads directory: ${name}`);
    }
    if (!stat.isFile()) {
      throw new Error(`Non-file entry rejected in downloads directory: ${name}`);
    }
    if (name.toLowerCase().endsWith('.pkg') || STORE_PKG_RE.test(name)) {
      throw new Error(`Store PKG must never be placed in downloads directory: ${name}`);
    }
    if (!PUBLIC_PACKAGE_NAMES.has(name)) {
      throw new Error(`Unknown or unapproved file in downloads directory: ${name}`);
    }
    if (stat.size <= 0) {
      throw new Error(`Empty package rejected in downloads directory: ${name}`);
    }

    found[name] = { size: stat.size, path: fullPath };
  }

  return found;
}

function readReleaseManifest(manifestPath) {
  if (!manifestPath || !existsSync(manifestPath)) {
    return null;
  }
  const stat = lstatSync(manifestPath);
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new Error(`Release manifest must be a regular file: ${manifestPath}`);
  }

  const parsed = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (!parsed || parsed.schemaVersion !== 1 || !parsed.files || typeof parsed.files !== 'object') {
    throw new Error(`Invalid release manifest structure: ${manifestPath}`);
  }

  const manifestKeys = Object.keys(parsed.files);
  if (
    manifestKeys.length !== PUBLIC_PACKAGES.length ||
    manifestKeys.some((key) => !PUBLIC_PACKAGE_NAMES.has(key))
  ) {
    throw new Error(`Release manifest must contain exactly the four approved public filenames.`);
  }

  return parsed.files;
}

export function resolveBuildPackages({
  downloadsDir,
  isVercel = false,
  publishDownloads = false,
  releaseSourceDir = '',
  manifestPath = ''
}) {
  const resolvedDownloads = resolve(downloadsDir);
  const found = inspectDownloadsDir(resolvedDownloads);
  const presentNames = Object.keys(found);

  if (isVercel && presentNames.length > 0 && !publishDownloads) {
    throw new Error('Review desktop packages and verify SHA-256 before enabling PUBLISH_DOWNLOADS.');
  }

  if (isVercel && !publishDownloads) {
    return {};
  }

  if (publishDownloads) {
    for (const def of PUBLIC_PACKAGES) {
      if (!found[def.publicName]) {
        throw new Error(
          `PUBLISH_DOWNLOADS=1 requires all four verified packages in ${downloadsDir} (missing ${def.publicName}).`
        );
      }
    }

    let expectedFiles = null;
    if (releaseSourceDir) {
      expectedFiles = verifyReleaseSource(releaseSourceDir).files;
    } else if (manifestPath) {
      expectedFiles = readReleaseManifest(resolve(manifestPath));
    }

    if (!expectedFiles) {
      throw new Error(
        'PUBLISH_DOWNLOADS=1 requires SHA-256 verification via npm run stage:release or RELEASE_SOURCE_DIR.'
      );
    }

    const packages = {};
    for (const def of PUBLIC_PACKAGES) {
      const staged = found[def.publicName];
      const expected = expectedFiles[def.publicName];
      if (!expected || typeof expected.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(expected.sha256)) {
        throw new Error(`Missing verified SHA-256 hash for ${def.publicName}.`);
      }

      const actualSha = sha256File(staged.path);
      if (actualSha !== expected.sha256 || staged.size !== expected.size) {
        throw new Error(
          `SHA-256 verification failed for staged ${def.publicName}: expected ${expected.sha256}, got ${actualSha}`
        );
      }

      packages[def.publicName] = { size: staged.size };
    }

    return packages;
  }

  const packages = {};
  for (const name of presentNames) {
    packages[name] = { size: found[name].size };
  }
  return packages;
}
