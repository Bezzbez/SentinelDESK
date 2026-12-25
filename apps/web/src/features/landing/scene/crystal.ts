import * as T from 'three';
import { blue, edges, glass, glow, paleBlue, violet } from './materials';

/** A corner of a hexagon with this radius, counted from the top. */
const corner = (radius: number, i: number) => {
  const angle = Math.PI / 2 + (i * Math.PI) / 3;
  return new T.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius);
};

/** The brand symbol: six metal corners around a crystal. */
export function createCrystal(softLight: T.Texture) {
  const group = new T.Group();
  const heart = new T.Group();

  const metal = new T.MeshStandardMaterial({ color: 0x77839a, metalness: 0.55, roughness: 0.38 });
  const corners = Array.from({ length: 6 }, (_, i) => {
    const cut = (radius: number, to: number) => corner(radius, i).lerp(corner(radius, to), 0.4);
    const shape = new T.Shape([
      cut(2, i - 1),
      corner(2, i),
      cut(2, i + 1),
      cut(1.62, i + 1),
      corner(1.62, i),
      cut(1.62, i - 1),
    ]);
    const body = new T.ExtrudeGeometry(shape, {
      depth: 0.5,
      bevelEnabled: true,
      bevelSize: 0.04,
      bevelThickness: 0.05,
      bevelSegments: 2,
    });
    const mesh = new T.Mesh(body, metal);
    mesh.position.z = -0.25;
    group.add(mesh);
    return { mesh, away: corner(1, i) };
  });

  const seal = new T.Mesh(
    new T.TorusGeometry(1.57, 0.018, 6, 6),
    new T.MeshBasicMaterial({ color: blue, transparent: true }),
  );
  seal.rotation.z = Math.PI / 2;
  group.add(seal);

  const shell = new T.IcosahedronGeometry(1.32, 0);
  heart.add(new T.Mesh(shell, glass(0x1b4f8f, paleBlue, 0.08, 0.5)), edges(shell, paleBlue, 0.75));
  for (const [i, radius] of [0.92, 0.62, 0.34].entries()) {
    const shape = new T.OctahedronGeometry(radius, 0);
    const odd = i % 2 === 1;
    heart.add(
      new T.Mesh(shape, glass(blue, odd ? violet : 0xd8f4ff, 0.08 + i * 0.12, 0.4)),
      edges(shape, odd ? violet : 0xbfeaff, 0.8),
    );
  }
  const halo = glow(softLight, 0x4cb8ff, 4.6, 0.5);
  group.add(heart, halo, glow(softLight, 0xdff6ff, 1.1, 0.8));

  const rings = [
    { radius: 2.5, x: 1.25, y: 0.25, color: blue, speed: 0.3 },
    { radius: 2.75, x: 1.7, y: -0.45, color: violet, speed: -0.22 },
  ].map(({ radius, x, y, color, speed }) => {
    const ring = new T.Mesh(
      new T.TorusGeometry(radius, 0.035, 8, 90, Math.PI * 1.45),
      new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }),
    );
    ring.rotation.set(x, y, 0);
    group.add(ring);
    return { ring, speed };
  });

  return {
    group,
    /** `open` moves the corners apart, and `seal` lights the line that closes them. Both 0 to 1. */
    tick(time: number, open: number, sealed: number) {
      heart.rotation.set(Math.sin(time * 0.3) * 0.2, time * 0.28, 0);
      heart.scale.setScalar(1 + open * 0.16);
      for (const { ring, speed } of rings) {
        ring.rotation.z = time * speed;
        ring.scale.setScalar(1 + open * 0.24);
      }
      for (const { mesh, away } of corners) {
        mesh.position.x = away.x * open * 0.62;
        mesh.position.y = away.y * open * 0.62;
      }
      seal.material.opacity = 1 - open;
      seal.scale.setScalar(1 + sealed * 0.03);
      halo.material.opacity = 0.5 + sealed * 0.4;
      halo.scale.setScalar(4.6 + sealed * 1.6);
      group.rotation.y = Math.sin(time * 0.22) * 0.28;
    },
  };
}
