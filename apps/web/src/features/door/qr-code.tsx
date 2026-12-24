import { create } from 'qrcode';
import { useMemo } from 'react';

const quietZone = 4;

/** Drawn in the browser: the secret in it never goes to another service. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const { path, size } = useMemo(() => {
    const { modules } = create(text, { errorCorrectionLevel: 'M' });
    let path = '';
    modules.data.forEach((dark, index) => {
      const x = (index % modules.size) + quietZone;
      const y = Math.floor(index / modules.size) + quietZone;
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    });
    return { path, size: modules.size + 2 * quietZone };
  }, [text]);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className="size-48 shrink-0 rounded-lg bg-[#fff]"
    >
      <path d={path} fill="#000" />
    </svg>
  );
}
