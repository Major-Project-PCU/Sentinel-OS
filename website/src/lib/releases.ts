import config from "../../site.config.json";

export const REPO_URL = `https://github.com/${config.github.owner}/${config.github.repo}`;
export const RELEASES_URL = `${REPO_URL}/releases`;

export interface ReleaseAsset {
  name: string;
  url: string;
  size: number;
  kind: "exe" | "msi";
  /** Hex SHA-256 when GitHub reports it for the asset. */
  sha256: string | null;
}

export interface ReleaseInfo {
  version: string;
  publishedAt: string;
  pageUrl: string;
  prerelease: boolean;
  /** Setup .exe first (recommended), then .msi. */
  assets: ReleaseAsset[];
}

/** No release has been published yet, or it has no Windows installers. */
export const NO_RELEASE = "none" as const;

interface GitHubAsset {
  name: string;
  browser_download_url: string;
  size: number;
  digest?: string | null;
}

interface GitHubRelease {
  tag_name: string;
  published_at: string;
  html_url: string;
  prerelease: boolean;
  assets: GitHubAsset[];
}

const CACHE_KEY = "sentinelos.latest-release";
const CACHE_MS = 10 * 60 * 1000;
const TIMEOUT_MS = 6000;

export function parseRelease(raw: GitHubRelease): ReleaseInfo | typeof NO_RELEASE {
  const assets: ReleaseAsset[] = raw.assets
    .map((a): ReleaseAsset | null => {
      const lower = a.name.toLowerCase();
      const kind = lower.endsWith(".msi") ? "msi" : lower.endsWith("-setup.exe") ? "exe" : null;
      if (!kind) return null;
      const sha = a.digest?.startsWith("sha256:") ? a.digest.slice(7) : null;
      return { name: a.name, url: a.browser_download_url, size: a.size, kind, sha256: sha };
    })
    .filter((a): a is ReleaseAsset => a !== null)
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "exe" ? -1 : 1));

  if (assets.length === 0) return NO_RELEASE;
  return {
    version: raw.tag_name.replace(/^v/, ""),
    publishedAt: raw.published_at,
    pageUrl: raw.html_url,
    prerelease: raw.prerelease,
    assets,
  };
}

/**
 * The latest published release from GitHub, cached for the session so
 * moving between pages does not spend the visitor's API rate limit.
 * Throws on network failure; resolves NO_RELEASE when none exists yet.
 */
export async function latestRelease(): Promise<ReleaseInfo | typeof NO_RELEASE> {
  try {
    const cached = JSON.parse(sessionStorage.getItem(CACHE_KEY) ?? "null") as { at: number; value: ReleaseInfo | typeof NO_RELEASE } | null;
    if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  } catch {
    // Storage unavailable or corrupt: fetch instead.
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`https://api.github.com/repos/${config.github.owner}/${config.github.repo}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
    });
    let value: ReleaseInfo | typeof NO_RELEASE;
    if (res.status === 404) value = NO_RELEASE;
    else if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    else value = parseRelease((await res.json()) as GitHubRelease);

    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), value }));
    } catch {
      // Not cached; fine.
    }
    return value;
  } finally {
    window.clearTimeout(timer);
  }
}

export function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}
