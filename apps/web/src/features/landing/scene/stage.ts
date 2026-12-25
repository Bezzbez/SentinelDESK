import { createRoot, type RootStore } from '@react-three/fiber';
import type { ReactNode } from 'react';
import * as T from 'three';
import { idle } from '@/lib/idle';
import { createRenderer, createWorld, warmUp, type World } from './world';

export interface Stage {
  store: RootStore;
  world: World;
  show: (content: ReactNode) => void;
}

// React Three Fiber still makes a Clock, and three.js warns about each one. Nothing here uses it.
T.setConsoleFunction((type, message, ...more) => {
  // eslint-disable-next-line no-console -- three.js wrote this
  if (!message.startsWith('THREE.Clock:')) console[type](message, ...more);
});

/**
 * Prepares the hall in small steps, while its picture is still shown. When `signal` ends, at any
 * step or later, everything is given back.
 */
export async function openStage(box: HTMLElement, signal: AbortSignal): Promise<Stage> {
  const canvas = document.createElement('canvas');
  canvas.className = 'block size-full';
  const closing: (() => void)[] = [() => canvas.remove()];
  const close = () => closing.splice(0).forEach((undo) => undo());
  signal.addEventListener('abort', close, { once: true });
  const step = async () => {
    await idle();
    signal.throwIfAborted();
  };

  try {
    box.append(canvas);
    const gl = createRenderer(canvas);
    closing.unshift(() => gl.dispose());
    await step();

    const world = await createWorld();
    closing.unshift(world.dispose);
    await step();

    const root = createRoot(canvas);
    closing.unshift(() => root.unmount());
    const { width, height } = box.getBoundingClientRect();
    await root.configure({
      gl,
      flat: true,
      // More pixels than this cost a lot and are hardly seen in a scene of light and glass.
      dpr: [1, 1.5],
      frameloop: 'never',
      size: { width, height, top: 0, left: 0 },
      camera: { fov: 45, near: 0.1, far: 120, position: [0, 0.5, 15.5] },
    });
    const store = root.render(null);
    const { scene, camera, setSize } = store.getState();
    scene.add(world.group);
    await step();
    await warmUp(gl, scene, camera);
    await step();

    const watcher = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect;
      setSize(width, height);
    });
    watcher.observe(box);
    closing.unshift(() => watcher.disconnect());
    return { store, world, show: (content) => void root.render(content) };
  } catch (problem) {
    close();
    throw problem;
  }
}
