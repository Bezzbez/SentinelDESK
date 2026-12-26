import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { blue, edges, glass, glow, lightLine, paleBlue, violet } from './materials';
import { corners, createCube, half, ringArmor, ringLight, steel } from './metal';

/** Points of glass in the corners of the cube, all pointing away from its middle. */
function points() {
  const up = new T.Vector3(0, 1, 0);
  return mergeGeometries(
    corners.map((corner) => {
      const away = corner.clone().normalize();
      return new T.ConeGeometry(0.4, 0.78, 3)
        .toNonIndexed()
        .applyQuaternion(new T.Quaternion().setFromUnitVectors(up, away))
        .translate(...away.multiplyScalar(1.62).toArray());
    }),
  );
}

/** Thin light from the middle to every corner. */
function spokes() {
  const shape = new T.BufferGeometry().setFromPoints(
    corners.flatMap((corner) => [corner.clone().multiplyScalar(0.2), corner.clone()]),
  );
  return new T.LineSegments(
    shape,
    new T.LineBasicMaterial({
      color: 0x7fb4ff,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
}

/** The brand symbol: a cube of steel around a crystal. Along its diagonal it is a hexagon. */
export function createCrystal(softLight: T.Texture) {
  const group = new T.Group();
  group.scale.setScalar(1.12);
  const metal = steel();

  const frame = new T.Group();
  frame.rotation.set(-Math.atan(Math.SQRT1_2), -Math.PI / 4, 0);
  const cube = createCube(metal);
  const pointShape = points();
  const tips = new T.Group().add(
    new T.Mesh(pointShape, glass(0x3f8fe8, 0xc4e6ff, 0.14, 0.5)),
    edges(pointShape, paleBlue, 0.55),
  );
  frame.add(cube.mesh, tips, spokes());
  group.add(frame);

  const heart = new T.Group();
  const shell = new T.BoxGeometry(half * 1.25, half * 1.25, half * 1.25);
  const inside = new T.Group().add(
    new T.Mesh(shell, glass(0x1b4f8f, paleBlue, 0.1, 0.5)),
    edges(shell, paleBlue, 0.75),
  );
  inside.rotation.copy(frame.rotation);
  heart.add(inside);
  for (const [i, radius] of [0.78, 0.42].entries()) {
    const shape = new T.OctahedronGeometry(radius, 0);
    heart.add(
      new T.Mesh(shape, glass(blue, i ? 0xd8f4ff : violet, 0.16 + i * 0.14, 0.45)),
      edges(shape, i ? 0xdff6ff : violet, 0.85),
    );
  }
  const halo = glow(softLight, 0x4cb8ff, 4.6, 0.5);
  group.add(heart, halo, glow(softLight, 0xdff6ff, 1.1, 0.8));

  const armor = ringArmor();
  const line = ringLight();
  const clock = { value: 0 };
  const rings = [
    { size: 1, x: -1.22, y: 0.48, start: 2.46, color: blue, speed: 0.3 },
    { size: 1.07, x: -1.22, y: -0.48, start: 1, color: violet, speed: -0.22 },
  ].map(({ size, x, y, start, color, speed }) => {
    const ring = new T.Group().add(
      new T.Mesh(armor, metal),
      new T.Mesh(line, lightLine(color, clock)),
    );
    ring.rotation.set(x, y, start);
    group.add(ring);
    return { ring, size, start, speed };
  });

  return {
    group,
    /** `open` moves the corners apart, and `sealed` lets the middle shine. Both 0 to 1. */
    tick(time: number, open: number, sealed: number) {
      clock.value = time;
      heart.rotation.set(Math.sin(time * 0.3) * 0.2, time * 0.28, 0);
      heart.scale.setScalar(1 + open * 0.16);
      for (const { ring, size, start, speed } of rings) {
        ring.rotation.z = start + time * speed;
        ring.scale.setScalar(size * (1 + open * 0.24));
      }
      cube.move(open);
      tips.scale.setScalar(1 + open * 0.28);
      halo.material.opacity = 0.5 + sealed * 0.4;
      halo.scale.setScalar(4.6 + sealed * 1.6);
      group.rotation.y = Math.sin(time * 0.22) * 0.28;
    },
  };
}
