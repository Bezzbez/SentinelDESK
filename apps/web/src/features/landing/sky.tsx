'use client';

import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { PauseButton } from '@/components/pause-button';
import { cn } from '@/lib/cn';
import { idle, painted } from '@/lib/idle';
import { canShowScene, goodNetwork } from './capable';
import type { SceneProps } from './scene/scene';

/** Someone who comes back to this page has the scene already, however slow the network is by now. */
let downloaded = false;

/**
 * Loads the scene once the picture is on the screen and the browser has nothing better to do. In
 * two parts, because the browser stands still while it starts one.
 */
async function loadScene(signal: AbortSignal) {
  await painted();
  await idle(2_000);
  signal.throwIfAborted();
  if (!canShowScene()) return null;
  if (!downloaded) await goodNetwork(signal);
  await import('./scene/world');
  await idle();
  signal.throwIfAborted();
  const { default: Scene } = await import('./scene/scene');
  downloaded = true;
  return Scene;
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
    const leaving = new AbortController();
    loadScene(leaving.signal).then(
      (loaded) => {
        if (!leaving.signal.aborted) setScene(() => loaded);
      },
      () => {},
    );
    // Someone may turn motion off while the page is open.
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const stop = () => calm.matches && setScene(null);
    calm.addEventListener('change', stop);
    return () => {
      leaving.abort();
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
              'absolute inset-x-0 top-0 h-[62svh] bg-[url(/brand/crystal-hall-phone.webp)] bg-cover bg-center transition-opacity duration-700 beside:h-full beside:bg-[url(/brand/crystal-hall.webp)] beside:bg-[71%_50%]',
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
          <div className="absolute inset-0 bg-[url(/brand/paper.webp)] bg-size-[24rem] mask-[linear-gradient(transparent_12%,rgb(0_0_0/0.9)_52%,#000)] beside:mask-[linear-gradient(90deg,rgb(0_0_0/0.94)_6%,rgb(0_0_0/0.8)_34%,transparent_60%)]" />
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
