import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Half an edge of the cube. Seen along its diagonal, its outline is a hexagon with radius 2.05. */
export const half = 1.255;
/** Both rings have the same shape. One is drawn larger. */
const ringRadius = 2.6;

/**
 * Steel under a cold light from above, painted once. The surface looks up its color here, so it
 * needs no lamps.
 */
export function steel() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d')!;
  pen.fillStyle = '#0d1420';
  pen.fillRect(0, 0, 128, 128);
  const light = (x: number, y: number, size: number, color: string) => {
    const fade = pen.createRadialGradient(x, y, 0, x, y, size);
    fade.addColorStop(0, color);
    fade.addColorStop(1, 'transparent');
    pen.fillStyle = fade;
    pen.fillRect(0, 0, 128, 128);
  };
  light(30, 34, 62, 'rgb(196 216 244 / 0.95)');
  light(102, 40, 46, 'rgb(104 134 180 / 0.7)');
  light(64, 112, 48, 'rgb(74 120 190 / 0.5)');
  light(118, 84, 34, 'rgb(150 120 235 / 0.5)');
  const matcap = new T.CanvasTexture(canvas);
  matcap.colorSpace = T.SRGBColorSpace;
  return new T.MeshMatcapMaterial({ matcap, vertexColors: true });
}

type Color = readonly [number, number, number];
/** Brighter than white, so that it shines wherever it faces. */
const lit: Color = [1.2, 6, 13];

/** Paints a piece in one color. The side that faces the crystal takes on some of its blue. */
function paint(shape: T.BufferGeometry, color: Color, crystal?: T.Vector3) {
  const [at, facing] = [shape.getAttribute('position'), shape.getAttribute('normal')];
  const colors = new Float32Array(at.count * 3);
  const [spot, side] = [new T.Vector3(), new T.Vector3()];
  for (let i = 0; i < at.count; i++) {
    colors.set(color, i * 3);
    if (!crystal || color === lit) continue;
    const away = spot.fromBufferAttribute(at, i).sub(crystal).negate();
    const near = side.fromBufferAttribute(facing, i).dot(away) / away.lengthSq();
    const [red, green, blue] = color;
    const glow = Math.max(0, near) * 1.15;
    colors.set([red * (1 + glow * 0.5), green * (1 + glow * 2), blue * (1 + glow * 4)], i * 3);
  }
  return shape.setAttribute('color', new T.BufferAttribute(colors, 3));
}
const gray = (light: number): Color => [light, light, light * 1.06];

/** A bar along x with cut edges, which catch the light. */
function bar(from: number, to: number, wide: number, deep: number, cut = 0.025) {
  const [x, y] = [wide / 2 - cut, deep / 2 - cut];
  const profile = new T.Shape([
    new T.Vector2(-x, -y),
    new T.Vector2(x, -y),
    new T.Vector2(x, y),
    new T.Vector2(-x, y),
  ]);
  const shape = new T.ExtrudeGeometry(profile, {
    depth: to - from - 2 * cut,
    bevelSize: cut,
    bevelThickness: cut,
    bevelSegments: 1,
  });
  return shape.translate(0, 0, from + cut).rotateY(Math.PI / 2);
}

/** One corner of the cube: three half edges with plates on them, all leading away from it. */
function cornerPiece() {
  const crystal = new T.Vector3(-half, -half, -half);
  const parts: [T.BufferGeometry, Color][] = [
    [bar(-half + 0.02, 0, 0.17, 0.17), gray(0.45)],
    [bar(-0.8, -0.17, 0.24, 0.24), gray(0.85)],
    [bar(-half + 0.1, -0.84, 0.21, 0.21), gray(0.62)],
    // Lines of light: in the joint in the middle of an edge, and along two sides of each plate.
    [bar(-half + 0.03, -half + 0.075, 0.185, 0.185, 0.005), lit],
    [bar(-0.68, -0.3, 0.25, 0.022, 0.002), lit],
  ];
  const edge = parts.map(([shape, color]) => [shape, color] as const);
  const turned = (turn: (shape: T.BufferGeometry) => T.BufferGeometry) =>
    edge.map(([shape, color]) => paint(turn(shape.clone()), color, crystal));
  return mergeGeometries([
    paint(bar(-0.14, 0.14, 0.28, 0.28), gray(1), crystal),
    ...turned((shape) => shape),
    ...turned((shape) => shape.rotateZ(Math.PI / 2)),
    ...turned((shape) => shape.rotateY(-Math.PI / 2)),
  ]);
}

/** The eight corners of a cube, as signs. */
export const corners = [1, -1].flatMap((x) =>
  [1, -1].flatMap((y) => [1, -1].map((z) => new T.Vector3(x, y, z))),
);

/** The cube, drawn in one go. `open` moves its corners apart, from 0 to 1. */
export function createCube(material: T.Material) {
  const mesh = new T.InstancedMesh(cornerPiece(), material, corners.length);
  mesh.frustumCulled = false;
  const turns = corners.map(({ x, y, z }) => {
    const [a, b] = [new T.Vector3(x, 0, 0), new T.Vector3(0, y, 0)];
    // A piece can be turned but not mirrored. Every second corner takes its edges in another order.
    const [first, second] = x * y * z > 0 ? [a, b] : [b, a];
    return new T.Matrix4().makeBasis(first, second, new T.Vector3(0, 0, z));
  });
  let shown = -1;
  const move = (open: number) => {
    if (open === shown) return;
    shown = open;
    const reach = half + open * 0.36;
    for (const [i, turn] of turns.entries()) {
      const { x, y, z } = corners[i]!;
      mesh.setMatrixAt(i, turn.setPosition(x * reach, y * reach, z * reach));
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  move(0);
  return { mesh, move };
}

/** A piece of a flat ring, lying in the plane of x and y. */
function arc(from: number, to: number, wide: number, deep: number, z: number, light: number) {
  const outline = new T.Shape();
  outline.absarc(0, 0, ringRadius + wide / 2, from, to, false);
  outline.absarc(0, 0, ringRadius - wide / 2, to, from, true);
  const shape = new T.ExtrudeGeometry(outline, {
    depth: deep,
    curveSegments: Math.ceil((to - from) * 14),
    bevelSize: 0.015,
    bevelThickness: 0.015,
    bevelSegments: 1,
  });
  return paint(shape.translate(0, 0, z - deep / 2), gray(light), new T.Vector3());
}

/** Where a ring wears its armor, as angles. Between the pieces only its light is left. */
const armor = [
  [0, 1.2],
  [3.2, 4.5],
] as const;
const ringLength = 4.55;

/** Two rails with room for a line of light between them, held by clamps. */
export const ringArmor = () =>
  mergeGeometries(
    armor.flatMap(([from, to]) => [
      arc(from, to, 0.1, 0.08, 0.085, 0.85),
      arc(from, to, 0.1, 0.08, -0.085, 0.65),
      ...[from, from + (to - from) * 0.62, to - 0.12].map((at) =>
        arc(at, at + 0.12, 0.2, 0.3, 0, 1),
      ),
    ]),
  );

/** The line of light itself: a band seen from both sides, bright in the middle and soft around it. */
export const ringLight = () =>
  new T.CylinderGeometry(
    ringRadius,
    ringRadius,
    0.24,
    96,
    1,
    true,
    Math.PI / 2,
    ringLength,
  ).rotateX(Math.PI / 2);
