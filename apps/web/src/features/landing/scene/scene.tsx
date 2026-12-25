'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import type { PerspectiveCamera } from 'three';
import { view } from '../view';
import { openStage, type Stage } from './stage';
import type { World } from './world';

export interface SceneProps {
  /** Off screen nothing is drawn. Paused, only a new window size draws once more. */
  motion: 'on' | 'paused' | 'off';
  onReady: () => void;
  /** This device cannot draw it well, so the picture is better. */
  onTooSlow: () => void;
}

const frameloop = { on: 'always', paused: 'demand', off: 'never' } as const;

export default function Scene({ motion, onReady, onTooSlow }: SceneProps) {
  const box = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<Stage>();
  const tell = useRef({ onReady, onTooSlow });
  useEffect(() => {
    tell.current = { onReady, onTooSlow };
  });

  useEffect(() => {
    const leaving = new AbortController();
    const { signal } = leaving;
    const tooSlow = () => signal.aborted || tell.current.onTooSlow();
    openStage(box.current!, signal).then((opened) => {
      if (signal.aborted) return;
      opened.store
        .getState()
        .gl.domElement.addEventListener('webglcontextlost', tooSlow, { once: true, signal });
      setStage(opened);
      tell.current.onReady();
    }, tooSlow);
    return () => leaving.abort();
  }, []);

  useEffect(() => {
    if (!stage) return;
    stage.show(
      <>
        <Hall world={stage.world} moving={motion === 'on'} />
        <Pace onTooSlow={() => tell.current.onTooSlow()} />
      </>,
    );
    const { setFrameloop, invalidate } = stage.store.getState();
    setFrameloop(frameloop[motion]);
    invalidate();
  }, [stage, motion]);

  return <div ref={box} className="absolute inset-0 overflow-hidden" />;
}

function Hall({ world, moving }: { world: World; moving: boolean }) {
  const { camera, size, invalidate } = useThree();

  // The text stands on the left, or on phones below, so the crystal moves out of its way.
  useEffect(() => {
    const { width, height } = size;
    // The same rule as "beside" in globals.css.
    const phone = width < 761 || width < height;
    const lens = camera as PerspectiveCamera;
    lens.fov = phone ? 58 : 45;
    lens.setViewOffset(
      width,
      height,
      phone ? 0 : -width * 0.21,
      phone ? height * 0.24 : 0,
      width,
      height,
    );
    lens.updateProjectionMatrix();
    invalidate();
  }, [camera, size, invalidate]);

  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    const follow = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      pointer.current = {
        x: event.clientX / innerWidth - 0.5,
        y: event.clientY / innerHeight - 0.5,
      };
    };
    addEventListener('pointermove', follow, { passive: true });
    return () => removeEventListener('pointermove', follow);
  }, []);

  const now = useRef({ time: 0, x: 0, y: 0, depth: 0 });
  useFrame((_, passed) => {
    const at = now.current;
    if (moving) {
      // After a hidden tab a lot of time has passed, which must not become one big jump.
      const step = Math.min(0.05, passed);
      const near = Math.min(1, step * 6);
      at.time += step;
      at.x += (pointer.current.x - at.x) * near;
      at.y += (pointer.current.y - at.y) * near;
      at.depth += (view.depth - at.depth) * near;
    }
    const closer = size.width < size.height ? 2 : 7.5;
    camera.position.set(at.x * 0.7, 0.5 - at.y * 0.4, 15.5 - at.depth * closer);
    camera.lookAt(0, 0.1, 0);
    world.crystal.tick(at.time, view.open, view.sealed);
    world.corridor.tick(at.time);
  });
  return <primitive object={world.group} />;
}

/** Fewer pixels first when drawing takes too long. If that does not help either, the picture. */
const steps = [1, 0.75];
const tooLong = 1 / 28;

function Pace({ onTooSlow }: { onTooSlow: () => void }) {
  const setDpr = useThree((state) => state.setDpr);
  const measured = useRef({ frames: -5, time: 0, step: 0 });
  useFrame((_, passed) => {
    const now = measured.current;
    // The first pictures say little, and a hidden tab makes one very long.
    if (passed > 0.5) return;
    now.frames += 1;
    if (now.frames <= 0) return;
    now.time += passed;
    // A second is enough, so that a slow device does not have to struggle through 60 pictures.
    if (now.frames < 60 && now.time < 1) return;
    const slow = now.time / now.frames > tooLong;
    now.frames = now.time = 0;
    if (!slow) return;
    const next = steps[now.step++];
    if (next) setDpr(next);
    else onTooSlow();
  });
  return null;
}
