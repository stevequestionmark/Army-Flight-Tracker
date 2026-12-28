/**
 * Centralized application identity and build metadata.
 * APP_VERSION is injected at build/test time from package.json via vite.config.ts.
 */
export const APP_NAME = 'Army Aviation Flight Tracker';

export const APP_VERSION: string =
  typeof __APP_VERSION__ === 'string' && __APP_VERSION__.trim().length > 0
    ? __APP_VERSION__.trim()
    : '0.0.0';

export const APP_BUILD_DATE: string | null =
  typeof __APP_BUILD_DATE__ === 'string' && __APP_BUILD_DATE__.trim().length > 0
    ? __APP_BUILD_DATE__.trim()
    : null;

/**
 * Single centralized production URL configuration for the Share App QR code and copy action.
 * Override at build time via VITE_PRODUCTION_APP_URL if deploying to a different host.
 */
const DEFAULT_PRODUCTION_APP_URL = 'https://army-flight-tracker.stevequestionmark.workers.dev';

export const PRODUCTION_APP_URL: string =
  typeof import.meta.env?.VITE_PRODUCTION_APP_URL === 'string'
    ? import.meta.env.VITE_PRODUCTION_APP_URL
    : DEFAULT_PRODUCTION_APP_URL;

export type ProductionUrlResolution =
  | { ok: true; url: string }
  | { ok: false; reason: string };

function isLocalOrPreviewHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '[::1]' ||
    lower === '::1' ||
    lower.endsWith('.local') ||
    lower.endsWith('.localhost')
  );
}

/**
 * Validates that the configured production URL is a public HTTPS address
 * (never blank, localhost, or a temporary local preview address).
 */
export function resolveProductionAppUrl(rawUrl: string = PRODUCTION_APP_URL): ProductionUrlResolution {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return {
      ok: false,
      reason: 'The production app URL is not configured yet. Set VITE_PRODUCTION_APP_URL before sharing.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      reason: 'The configured production app URL is not a valid web address.',
    };
  }

  if (parsed.protocol !== 'https:') {
    return {
      ok: false,
      reason: 'The production app URL must use HTTPS.',
    };
  }

  if (isLocalOrPreviewHost(parsed.hostname)) {
    return {
      ok: false,
      reason: 'The production app URL cannot point to localhost or a local preview server.',
    };
  }

  // Normalize bare root URL cleanly without trailing slash while preserving explicit paths
  const normalized =
    parsed.pathname === '/' && !parsed.search && !parsed.hash
      ? `${parsed.origin}`
      : parsed.href;

  return { ok: true, url: normalized };
}
