/**
 * Loads the actual project README.md directly via Vite raw asset bundling.
 * Automatically stays synchronized with FlightTrackerPWA/README.md and is
 * precached by Workbox for full offline availability after PWA installation.
 */
export async function loadAppReadme(): Promise<string> {
  const mod = await import('../../README.md?raw');
  return typeof mod.default === 'string' ? mod.default : '';
}
