interface Connection extends EventTarget {
  saveData?: boolean;
  effectiveType?: string;
}

/**
 * Waits while data is being saved or the network is very slow. "3g" does not count: browsers guess
 * it from everything they load, and say it for minutes on lines that are fast enough. The page
 * never waits for the scene, so a line that really is that slow only shows the picture for longer.
 */
export function goodNetwork(signal: AbortSignal): Promise<void> {
  const { connection } = navigator as Navigator & { connection?: Connection };
  const good = () => !connection?.saveData && !/2g/.test(connection?.effectiveType ?? '');
  if (good()) return Promise.resolve();
  return new Promise((done) => {
    connection?.addEventListener('change', () => good() && done(), { signal });
  });
}

/**
 * Whether this device can draw the 3D scene. Everyone else keeps the picture, which shows the same
 * hall. Browsers that do not say how strong the device is get the benefit of the doubt: the
 * scene measures itself and gives up when it is slow.
 */
export function canShowScene(): boolean {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const { deviceMemory, hardwareConcurrency } = navigator as Navigator & { deviceMemory?: number };
  if ((deviceMemory ?? 8) <= 2 || (hardwareConcurrency || 8) <= 2) return false;
  try {
    // Refused when the processor would have to do the work of a graphics card.
    const gl = document
      .createElement('canvas')
      .getContext('webgl2', { failIfMajorPerformanceCaveat: true });
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return gl !== null;
  } catch {
    return false;
  }
}
