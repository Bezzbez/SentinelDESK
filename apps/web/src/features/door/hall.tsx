'use client';

import { Pause, Play } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/cn';
import styles from './hall.module.css';

/** The glowing lines of the picture, traced in its own coordinates. */
const lines = [
  { d: 'M718 305C800 385 930 505 1172 552', color: '#38bdf8' },
  { d: 'M963 207C1010 170 1070 145 1117 154Q1130 180 1131 208', color: '#38bdf8' },
  { d: 'M792 545Q798 585 814 606C900 595 1000 550 1048 490', color: '#a78bfa' },
  { d: 'M1200 345L1239 367C1215 400 1180 425 1140 440', color: '#a78bfa' },
];
const stars = [
  [1117, 154],
  [688, 384],
  [1239, 367],
  [814, 606],
  [1047, 490],
  [1033, 259],
  [879, 282],
] as const;

/** The living background of the sign-in pages. Only CSS moves it, so signing in never waits. */
export function Hall() {
  const [paused, setPaused] = useState(false);
  const Icon = paused ? Play : Pause;
  return (
    <>
      <div aria-hidden="true" className={cn(styles.hall, paused && styles.paused)}>
        <div className={styles.picture}>
          <div className={styles.image} />
          <div className={styles.core} />
          <svg viewBox="0 0 1344 756" className={styles.lines}>
            {lines.map(({ d, color }) => (
              <g key={d} stroke={color} className={styles.pulse}>
                <path d={d} pathLength={100} />
                <path d={d} pathLength={100} />
              </g>
            ))}
            {stars.map(([x, y]) => (
              <circle key={x} cx={x} cy={y} r={5} className={styles.star} />
            ))}
          </svg>
          <div className={styles.sheen}>
            <div className={styles.image} />
          </div>
        </div>
      </div>
      {/* For people who are distracted by it. Those who turned motion off never see it move. */}
      <button
        type="button"
        onClick={() => setPaused(!paused)}
        className="absolute top-4 right-4 flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-soft transition-colors duration-150 hover:text-ink motion-reduce:hidden"
      >
        <Icon aria-hidden="true" className="size-4" />
        <span className="max-sm:sr-only">
          {paused ? 'Play the animation' : 'Pause the animation'}
        </span>
      </button>
    </>
  );
}
