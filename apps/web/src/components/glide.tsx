'use client';

import { LazyMotion, MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';
import { duration, ease } from '@/lib/motion';

const features = () => import('./glide-features').then(({ domLayout }) => domLayout);

/**
 * Lets the `m` elements inside glide to a new place, which CSS cannot do from one parent to
 * another. The code for it arrives after the page: until then, and always for people who prefer
 * reduced motion, things simply appear in their new place.
 */
export function Glide({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={features} strict>
      <MotionConfig
        reducedMotion="user"
        transition={{ duration: duration.normal / 1000, ease: ease.glide }}
      >
        {children}
      </MotionConfig>
    </LazyMotion>
  );
}
