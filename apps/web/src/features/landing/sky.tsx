'use client';

import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { PauseButton } from '@/components/pause-button';
import { cn } from '@/lib/cn';
import { canShowScene } from './capable';
import type { SceneProps } from './scene/scene';

/** Runs once the page has loaded and has nothing better to do. */
function whenIdle(run: () => void): () => void {
  let cancel = () => {};
  const wait = () => {
    if ('requestIdleCallback' in window) {
      const id = requestIdleCallback(run, { timeout: 2_000 });
      cancel = () => cancelIdleCallback(id);
    } else {
      const id = setTimeout(run, 300);
      cancel = () => clearTimeout(id);
    }
  };
  if (document.readyState === 'complete') wait();
  else addEventListener('load', wait, { once: true });
  return () => {
    removeEventListener('load', wait);
    cancel();
  };
}

/**
 * The glass hall behind the story. It starts as a picture, and the 3D scene fades in over it when
 * the device can draw it. Whatever goes wrong, the picture stays.
 */
export function Sky() {
  const box = useRef<HTMLDivElement>(null);
  const [Scene, setScene] = useState<ComponentType<SceneProps> | null>(null);
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [onScreen, setOnScreen] = useState(true);

  useEffect(() => {
    let left = false;
    const cancel = whenIdle(() => {
      if (!canShowScene()) return;
      import('./scene/scene').then(
        (loaded) => {
          if (!left) setScene(() => loaded.default);
        },
        () => {},
      );
    });
    // Someone may turn motion off while the page is open.
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const stop = () => calm.matches && setScene(null);
    calm.addEventListener('change', stop);
    return () => {
      left = true;
      cancel();
      calm.removeEventListener('change', stop);
    };
  }, []);

  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setOnScreen(entry!.isIntersecting));
    watcher.observe(box.current!);
    return () => watcher.disconnect();
  }, []);

  const giveUp = () => {
    setScene(null);
    setReady(false);
  };
  const live = Scene !== null && ready;
  const motion = !onScreen ? 'off' : paused ? 'paused' : 'on';
  return (
    <>
      <div aria-hidden="true" className="absolute inset-0 -z-10">
        <div
          ref={box}
          data-scene={live ? motion : 'picture'}
          className="sticky top-0 h-svh overflow-hidden bg-bg"
        >
          <div
            className={cn(
              'absolute inset-x-0 top-0 h-[62svh] bg-[url(/brand/crystal-hall-phone.webp)] bg-cover bg-center transition-opacity duration-700 beside:h-full beside:bg-[url(/brand/crystal-hall.webp)] beside:bg-[72%_50%]',
              live && 'opacity-0',
            )}
          />
          {Scene && (
            <Safely onFail={giveUp}>
              <div
                className={cn(
                  'absolute inset-0 bg-[radial-gradient(90%_70%_at_70%_45%,#0f2242,var(--color-bg)_70%)] opacity-0 transition-opacity duration-700',
                  live && 'opacity-100',
                )}
              >
                <Scene motion={motion} onReady={() => setReady(true)} onTooSlow={giveUp} />
              </div>
            </Safely>
          )}
          {/* Keeps the text readable, wherever the light happens to be. */}
          <div className="absolute inset-0 bg-[linear-gradient(transparent_12%,rgb(8_13_24/0.9)_52%,var(--color-bg))] beside:bg-[linear-gradient(90deg,rgb(8_13_24/0.94)_6%,rgb(8_13_24/0.8)_34%,transparent_60%)]" />
        </div>
      </div>
      {/* In front of the text, which would cover it otherwise. */}
      {live && (
        <div className="pointer-events-none absolute inset-0 z-10">
          <div className="sticky top-0 flex h-svh items-end justify-end px-[max(5vw,1rem)] pb-4">
            <PauseButton paused={paused} onChange={setPaused} className="pointer-events-auto" />
          </div>
        </div>
      )}
    </>
  );
}

/** A scene that breaks takes only itself down. */
class Safely extends Component<{ onFail: () => void; children: ReactNode }> {
  override state = { failed: false };
  static getDerivedStateFromError = () => ({ failed: true });
  override componentDidCatch() {
    this.props.onFail();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}
