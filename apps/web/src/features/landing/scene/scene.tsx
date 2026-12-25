'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PerspectiveCamera } from 'three';
import * as T from 'three';
import { view } from '../view';
import { createCorridor, floor } from './corridor';
import { createCrystal } from './crystal';
import { dispose, glow, glowTexture, violet } from './materials';

export interface SceneProps {
  /** Off screen nothing is drawn. Paused, only a new window size draws once more. */
  motion: 'on' | 'paused' | 'off';
  onReady: () => void;
  /** This device cannot draw it well, so the picture is better. */
  onTooSlow: () => void;
}

const frameloop = { on: 'always', paused: 'demand', off: 'never' } as const;

export default function Scene({ motion, onReady, onTooSlow }: SceneProps) {
  const [prepared, setPrepared] = useState(false);
  return (
    <Canvas
      flat
      dpr={[1, 1.5]}
      // Nothing is drawn before the graphics card is ready, or the first scroll would wait for it.
      frameloop={prepared ? frameloop[motion] : 'never'}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      camera={{ fov: 45, near: 0.1, far: 120, position: [0, 0.5, 15.5] }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', onTooSlow, { once: true });
      }}
    >
      <hemisphereLight args={[0xbcdcff, 0x10182c, 1.5]} />
      <directionalLight intensity={2.4} position={[-4, 7, 9]} />
      <pointLight color={violet} intensity={60} distance={30} position={[5, -2, 4]} />
      <Hall moving={motion === 'on'} />
      <Prepare
        onReady={() => {
          setPrepared(true);
          onReady();
        }}
      />
      <Pace onTooSlow={onTooSlow} />
    </Canvas>
  );
}

/** Builds the shaders in the background, while the picture is still shown. */
function Prepare({ onReady }: { onReady: () => void }) {
  const { gl, scene, camera } = useThree();
  const ready = useRef(onReady);
  useEffect(() => {
    ready.current = onReady;
  });
  useEffect(() => {
    let left = false;
    void gl.compileAsync(scene, camera).then(() => {
      if (!left) ready.current();
    });
    return () => {
      left = true;
    };
  }, [gl, scene, camera]);
  return null;
}

function Hall({ moving }: { moving: boolean }) {
  const { camera, size, invalidate } = useThree();
  const { world, crystal, corridor } = useMemo(() => {
    const softLight = glowTexture();
    const crystal = createCrystal(softLight);
    const corridor = createCorridor();
    const pool = glow(softLight, 0x2f8ff0, 12, 0.4);
    pool.position.set(0, floor + 0.2, -0.5);
    pool.scale.y = 2.4;
    const world = new T.Group().add(corridor.mesh, crystal.group, pool);
    return { world, crystal, corridor };
  }, []);
  useEffect(() => () => dispose(world), [world]);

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
    crystal.tick(at.time, view.open, view.sealed);
    corridor.tick(at.time);
  });
  return <primitive object={world} />;
}

/** Fewer pixels first when drawing takes too long. If that does not help either, the picture. */
const steps = [1, 0.75];
const tooLong = 1 / 28;

function Pace({ onTooSlow }: { onTooSlow: () => void }) {
  const setDpr = useThree((state) => state.setDpr);
  const measured = useRef({ frames: -20, time: 0, step: 0 });
  useFrame((_, passed) => {
    const now = measured.current;
    // The first frames prepare everything, and a hidden tab makes one very long.
    if (passed > 0.5) return;
    now.frames += 1;
    if (now.frames <= 0) return;
    now.time += passed;
    if (now.frames < 60) return;
    const slow = now.time / now.frames > tooLong;
    now.frames = now.time = 0;
    if (!slow) return;
    const next = steps[now.step++];
    if (next) setDpr(next);
    else onTooSlow();
  });
  return null;
}
