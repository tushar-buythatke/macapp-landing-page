export type PlatformId = 'macos' | 'windows' | 'linux-x64' | 'linux-arm64';

export interface DownloadOption {
  id: PlatformId;
  osIcon: 'apple' | 'windows' | 'linux';
  name: string;
  shortLabel: string;
  buttonLabel: string;
  href: string;
  filename: string;
  requirement: string;
  architecture: string;
  previewSummary: string;
  statusLine: string;
}

const platforms: readonly DownloadOption[] = [
  {
    id: 'macos',
    osIcon: 'apple',
    name: 'macOS',
    shortLabel: 'macOS 14+',
    buttonLabel: 'Download for macOS',
    href: '/downloads/Buyhatke-Mac.dmg',
    filename: 'Buyhatke-Mac.dmg',
    requirement: 'macOS 14 Sonoma or newer',
    architecture: 'Universal (Apple Silicon and Intel)',
    previewSummary: 'Preview build for macOS 14+ (Universal, non-notarized)',
    statusLine: 'Preview build, non-notarized'
  },
  {
    id: 'windows',
    osIcon: 'windows',
    name: 'Windows',
    shortLabel: 'Windows x64',
    buttonLabel: 'Download for Windows',
    href: '/downloads/Buyhatke-Windows.exe',
    filename: 'Buyhatke-Windows.exe',
    requirement: 'Windows 10 or Windows 11',
    architecture: 'Portable x64 · WebView2 and .NET Framework 4.8',
    previewSummary: 'Preview build for Windows x64 (unsigned)',
    statusLine: 'Preview build, unsigned'
  },
  {
    id: 'linux-x64',
    osIcon: 'linux',
    name: 'Linux (x64)',
    shortLabel: 'Linux x64',
    buttonLabel: 'Download for Linux (x64)',
    href: '/downloads/Buyhatke-Linux-x64.tar.gz',
    filename: 'Buyhatke-Linux-x64.tar.gz',
    requirement: '64-bit desktop Linux with Chromium',
    architecture: 'x86_64 (Intel and AMD)',
    previewSummary: 'Preview build for Linux x64 (.tar.gz)',
    statusLine: 'Preview build'
  },
  {
    id: 'linux-arm64',
    osIcon: 'linux',
    name: 'Linux (ARM64)',
    shortLabel: 'Linux ARM64',
    buttonLabel: 'Download for Linux (ARM64)',
    href: '/downloads/Buyhatke-Linux-arm64.tar.gz',
    filename: 'Buyhatke-Linux-arm64.tar.gz',
    requirement: '64-bit ARM desktop Linux with Chromium',
    architecture: 'ARM64 / aarch64',
    previewSummary: 'Preview build for Linux ARM64 (.tar.gz)',
    statusLine: 'Preview build'
  }
] as const;

interface PackageMeta {
  size: number;
}

export type ResolvedDownloadOption = DownloadOption & {
  available: boolean;
  sizeBytes: number | null;
  sizeLabel: string | null;
};

export function formatFileSize(bytes: number | null): string | null {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) {
    return null;
  }
  if (bytes >= 1_000_000) {
    return `${(bytes / 1_000_000).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1_000))} KB`;
}

declare const __PACKAGES__: Record<string, PackageMeta>;
export const DOWNLOAD_OPTIONS: readonly ResolvedDownloadOption[] = platforms.map((p) => {
  const meta = __PACKAGES__[p.filename];
  const sizeBytes = meta && typeof meta.size === 'number' && meta.size > 0 ? meta.size : null;
  return {
    ...p,
    available: sizeBytes !== null,
    sizeBytes,
    sizeLabel: formatFileSize(sizeBytes)
  };
});
export const HAS_ANY_DOWNLOADS = DOWNLOAD_OPTIONS.some((item) => item.available);

export interface DetectedPlatform {
  id: PlatformId | null;
  isMobile: boolean;
}

interface NavigatorUAData {
  platform?: string;
  mobile?: boolean;
  getHighEntropyValues?: (
    hints: string[]
  ) => Promise<{ architecture?: string; bitness?: string; platform?: string }>;
}

const CHROME_OS_RE = /\bcros\b|chrome\s*os/;
const UNSUPPORTED_OS_RE =
  /freebsd|openbsd|netbsd|dragonfly|sunos|solaris|haiku|playstation|nintendo|xbox|tizen|webos|smart-?tv/;
const ARM64_RE = /\b(aarch64|arm64|armv8l?)\b/;
const X64_RE = /\b(x86_64|x64|amd64|x86-64)\b/;
const NON_X64_RE = /\b(i[3-6]86|ia32|armv[5-7]l?|ppc64(?:le)?|s390x|riscv64|mips(?:64)?|arm32)\b/;

export function getDownloadById(id: PlatformId | null) {
  if (!id) return null;
  return DOWNLOAD_OPTIONS.find((item) => item.id === id) ?? null;
}

export function detectPlatformSync(): DetectedPlatform {
  if (typeof navigator === 'undefined') {
    return { id: null, isMobile: false };
  }

  const uaData = (navigator as Navigator & { userAgentData?: NavigatorUAData }).userAgentData;
  const ua = navigator.userAgent.toLowerCase();
  const platform = (uaData?.platform ?? navigator.platform ?? '').toLowerCase();
  const combined = `${platform} ${ua}`;

  const isMobile =
    Boolean(uaData?.mobile) ||
    /android|iphone|ipad|ipod|mobile/.test(ua) ||
    (platform === 'macintel' && navigator.maxTouchPoints > 1);

  if (isMobile) {
    return { id: null, isMobile: true };
  }

  if (CHROME_OS_RE.test(combined) || UNSUPPORTED_OS_RE.test(combined)) {
    return { id: null, isMobile: false };
  }

  if (platform.includes('win') || /windows nt/.test(ua)) {
    if (ARM64_RE.test(combined) || /\barm\b/.test(ua)) {
      return { id: null, isMobile: false };
    }
    if (/win64|wow64|x64|amd64|x86_64/.test(combined) || platform === 'windows') {
      return { id: 'windows', isMobile: false };
    }
    return { id: null, isMobile: false };
  }

  if (platform.includes('mac') || /macintosh|mac os x/.test(ua)) {
    return { id: 'macos', isMobile: false };
  }

  if (platform.includes('linux') || /\blinux\b/.test(ua)) {
    if (ARM64_RE.test(combined)) {
      return { id: 'linux-arm64', isMobile: false };
    }
    if (X64_RE.test(combined)) {
      return { id: 'linux-x64', isMobile: false };
    }
    if (NON_X64_RE.test(combined)) {
      return { id: null, isMobile: false };
    }
    return { id: null, isMobile: false };
  }

  return { id: null, isMobile: false };
}

export async function refinePlatformDetection(current: DetectedPlatform): Promise<DetectedPlatform> {
  if (typeof navigator === 'undefined' || current.isMobile) {
    return current;
  }

  const uaData = (navigator as Navigator & { userAgentData?: NavigatorUAData }).userAgentData;
  if (!uaData?.getHighEntropyValues) {
    return current;
  }

  try {
    const values = await uaData.getHighEntropyValues(['architecture', 'bitness', 'platform']);
    const plat = (values.platform ?? '').toLowerCase();
    const arch = (values.architecture ?? '').toLowerCase();
    const bitness = (values.bitness ?? '').trim();

    if (CHROME_OS_RE.test(plat) || UNSUPPORTED_OS_RE.test(plat)) {
      return { id: null, isMobile: false };
    }

    if (plat.includes('win')) {
      if (arch === 'x86' && bitness === '64') {
        return { id: 'windows', isMobile: false };
      }
      if (arch === 'arm' || bitness === '32') {
        return { id: null, isMobile: false };
      }
      return current;
    }

    if (plat.includes('mac')) {
      return { id: 'macos', isMobile: false };
    }

    if (plat.includes('linux')) {
      if (arch === 'arm' && bitness === '64') {
        return { id: 'linux-arm64', isMobile: false };
      }
      if (arch === 'x86' && bitness === '64') {
        return { id: 'linux-x64', isMobile: false };
      }
      if (arch || bitness) {
        return { id: null, isMobile: false };
      }
      return current;
    }
  } catch {
    return current;
  }

  return current;
}
