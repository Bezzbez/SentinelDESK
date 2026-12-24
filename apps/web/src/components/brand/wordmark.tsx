import { useId } from 'react';
import { cn } from '@/lib/cn';

const s =
  'M90 24C81 15 67 11.5 53 11.5C31 11.5 17 21 17 36C17 52 31 57 52 62C75 67.5 88 74 88 91C88 107 73 115.5 51 115.5C33 115.5 18 109 7 98';
const e = (x: number) => `M${x} 0h93v23h-93zM${x} 50h88v23h-63v31h68v23h-93z`;
const n = (x: number) => `M${x} 0h21l64 82V0h25v127h-21L${x + 25} 45v82h-25z`;

/** design/brand/wordmark.png redrawn. The small line under it is left out: too small to read. */
export function Wordmark({ className }: { className?: string }) {
  const light = useId();
  return (
    <svg
      viewBox="0 0 1378 127"
      role="img"
      aria-label="SentinelDesk"
      className={cn('fill-ink', className)}
    >
      <linearGradient id={light} gradientUnits="userSpaceOnUse" x1="4" y1="112" x2="98" y2="14">
        <stop offset="0" className="[stop-color:var(--color-blue)]" />
        <stop offset=".34" className="[stop-color:var(--color-ink)]" />
        <stop offset=".72" className="[stop-color:var(--color-ink)]" />
        <stop offset="1" className="[stop-color:var(--color-blue)]" />
      </linearGradient>
      <path d={s} fill="none" stroke={`url(#${light})`} strokeWidth="23" />
      <path d={e(122)} />
      <path d={n(238)} />
      <path d="M368 0h104v23h-39.5v104h-25V23H368z" />
      <path d="M490 0h25v127h-25z" />
      <path d={n(543)} />
      <path d={e(681)} />
      <path d="M799 0h25v104h60v23h-85z" />
      <path d="M903 0h54a63.5 63.5 0 0 1 0 127h-54V46h25v58h29a40.5 40.5 0 0 0 0-81h-54z" />
      <path d={e(1040)} />
      <path d={s} transform="translate(1152)" fill="none" className="stroke-ink" strokeWidth="23" />
      <path d="M1271 0h25v68l50-68h30l-47 57 48 70h-30l-37-51-14 16v35h-25z" />
    </svg>
  );
}
