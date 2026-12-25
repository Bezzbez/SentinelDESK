interface Connection {
  saveData?: boolean;
  effectiveType?: string;
}

/**
 * Whether the 3D scene is worth downloading here. Everyone else keeps the picture, which shows the
 * same hall. Browsers that do not say how strong the device is get the benefit of the doubt: the
 * scene measures itself and gives up when it is slow.
 */
export function canShowScene(): boolean {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const { connection, deviceMemory, hardwareConcurrency } = navigator as Navigator & {
    connection?: Connection;
    deviceMemory?: number;
  };
  if (connection?.saveData || /2g|3g/.test(connection?.effectiveType ?? '')) return false;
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
