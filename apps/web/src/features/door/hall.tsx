'use client';

import { useState } from 'react';
import { PauseButton } from '@/components/pause-button';
import { cn } from '@/lib/cn';
import styles from './hall.module.css';

/** The glow around a light, its tail, and its bright head: how long, in degrees, and how wide. */
const layers = [
  { length: 26, width: 7, opacity: 0.75 },
  { length: 48, width: 1.6, opacity: 0.3 },
  { length: 34, width: 1.8, opacity: 0.4 },
  { length: 20, width: 2, opacity: 0.7 },
  { length: 9, width: 1.7, opacity: 1 },
];

/** The living background of the sign-in pages. Only CSS moves it, so signing in never waits. */
export function Hall() {
  const [paused, setPaused] = useState(false);
  return (
    <>
      <div aria-hidden="true" className={cn(styles.hall, paused && styles.paused)}>
        <div className={styles.picture}>
          <div className={styles.image} />
          <div className={styles.core} />
          <div className={styles.sheen}>
            <div className={styles.image} />
          </div>
          <div className={styles.lights}>
            {['blue', 'violet'].map((ring) => (
              <div key={ring} className={styles.ring}>
                <div className={styles.light}>
                  <svg viewBox="-110 -110 220 220">
                    {layers.map(({ length, width, opacity }) => (
                      <circle
                        key={length}
                        r={100}
                        pathLength={360}
                        strokeDasharray={`${length} ${360 - length}`}
                        strokeWidth={width}
                        opacity={opacity}
                      />
                    ))}
                  </svg>
                </div>
              </div>
            ))}
            {[1, 2, 3, 4, 5, 6].map((corner) => (
              <i key={corner} className={styles.star} />
            ))}
          </div>
        </div>
      </div>
      <PauseButton paused={paused} onChange={setPaused} className="absolute top-4 right-4" />
    </>
  );
}
