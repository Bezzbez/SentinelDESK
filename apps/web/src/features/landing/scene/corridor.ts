import * as T from 'three';

export const floor = -2.5;

const deepBlue = [0.1, 0.42, 0.95];
const cyan = [0.18, 0.72, 1];
const purple = [0.45, 0.28, 0.95];
const magenta = [0.86, 0.24, 0.92];

/** What the shader draws on a panel. */
const Kind = { panel: 0, streak: 1, tile: 2 } as const;
type Facing = 'side' | 'face' | 'flat';

interface Panel {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  facing: Facing;
  color: number[];
  strength: number;
  kind: number;
}

/** The same numbers every time, so that the corridor looks the same on every visit. */
function numbersFrom(seed: number) {
  let s = seed;
  return () => {
    s = Math.imul(s ^ (s >>> 15), s | 1);
    s ^= s + Math.imul(s ^ (s >>> 7), s | 61);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
}

function plan(): Panel[] {
  const random = numbersFrom(41);
  const panels: Panel[] = [];
  const from = (low: number, high: number) => low + random() * (high - low);
  const chance = (share: number) => random() < share;
  const times = (count: number, make: () => void) => {
    for (let i = 0; i < count; i++) make();
  };
  /** Both walls are the same, and a shining floor shows everything again, weaker. */
  const add = (panel: Panel, reflected = true) => {
    for (const side of [1, -1]) {
      const here = { ...panel, x: panel.x * side };
      panels.push(here);
      if (reflected)
        panels.push({
          ...here,
          y: 2 * floor - panel.y,
          height: -panel.height,
          strength: panel.strength * 0.3,
        });
    }
  };
  const hue = (x: number) => (x > 5.6 || chance(0.22) ? purple : chance(0.35) ? cyan : deepBlue);
  const kind = Kind.panel;

  times(58, () => {
    const height = from(1, 6.5);
    add({
      x: from(3.1, 5.6),
      y: floor + height / 2 + from(0, 3),
      z: from(-42, 11),
      width: from(1.2, 6),
      height,
      facing: 'side',
      color: hue(4),
      strength: from(0.05, 0.17),
      kind,
    });
  });
  times(46, () => {
    const height = from(2, 8);
    const x = from(3.5, 10);
    add({
      x,
      y: floor + height / 2 + from(0, 2.5),
      z: from(-34, 6),
      width: from(0.4, 2.3),
      height,
      facing: 'face',
      color: hue(x),
      strength: from(0.05, 0.2),
      kind,
    });
  });
  times(190, () => {
    const x = from(2.9, 7.5);
    add({
      x,
      y: from(-2, 6.5),
      z: from(-40, 4),
      width: from(0.08, 0.7),
      height: from(0.08, 0.9),
      facing: chance(0.6) ? 'face' : 'side',
      color: chance(0.5) ? cyan : hue(x),
      strength: from(0.12, 0.5),
      kind,
    });
  });
  // The ceiling.
  times(60, () =>
    add(
      {
        x: from(0.2, 5),
        y: from(4.6, 7),
        z: from(-40, 2),
        width: from(0.2, 1.6),
        height: from(0.3, 3),
        facing: 'flat',
        color: chance(0.7) ? deepBlue : cyan,
        strength: from(0.08, 0.3),
        kind,
      },
      false,
    ),
  );
  times(34, () =>
    add({
      x: from(3, 8),
      y: from(-1.6, 3.6),
      z: from(-26, 5),
      width: from(1.5, 5),
      height: from(0.03, 0.07),
      facing: 'face',
      color: chance(0.6) ? cyan : purple,
      strength: from(0.4, 0.95),
      kind: Kind.streak,
    }),
  );
  times(70, () => {
    const z = from(-36, 12);
    add(
      {
        x: from(0.1, 5.5),
        y: floor,
        z,
        width: from(0.4, 1.7),
        height: from(0.6, 3.6),
        facing: 'flat',
        color: z > 1 && chance(0.34) ? magenta : chance(0.4) ? cyan : deepBlue,
        strength: from(0.06, 0.3),
        kind: Kind.tile,
      },
      false,
    );
  });
  // Two bright lines along the floor.
  add(
    {
      x: 2.75,
      y: floor + 0.01,
      z: -14,
      width: 0.09,
      height: 56,
      facing: 'flat',
      color: cyan,
      strength: 0.95,
      kind: Kind.tile,
    },
    false,
  );
  return panels;
}

/** A mirrored corridor of glass panels. All of them are drawn in one go. */
export function createCorridor() {
  const panels = plan();
  const shape = new T.PlaneGeometry(1, 1);
  const tint = new Float32Array(panels.length * 4);
  const kind = new Float32Array(panels.length);
  const time = { value: 0 };
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { time },
    vertexShader: `
      attribute vec4 tint;
      attribute float kind;
      varying vec4 c;
      varying vec2 u;
      varying float k, d, z;
      void main() {
        u = uv;
        c = tint;
        k = kind;
        vec4 w = instanceMatrix * vec4(position, 1.);
        z = w.z;
        vec4 p = modelViewMatrix * w;
        d = -p.z;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform float time;
      varying vec4 c;
      varying vec2 u;
      varying float k, d, z;
      void main() {
        vec2 e = min(u, 1. - u);
        float a;
        if (k > .5 && k < 1.5) {
          a = pow(max(0., 1. - abs(u.x * 2. - 1.)), 1.6) * (1. - abs(u.y * 2. - 1.));
        } else {
          float rim = 1. - smoothstep(0., .03, min(e.x, e.y));
          a = (k > 1.5 ? .55 + .45 * u.y : .25 + .75 * u.y) + rim * .55;
        }
        // Light that runs along the corridor, and air that swallows what is far away.
        float wave = 1. + .55 * pow(.5 + .5 * sin(z * .22 + time * .7), 6.);
        float air = smoothstep(.6, 5.5, d) * exp(-max(0., d - 9.) * .028);
        gl_FragColor = vec4(c.rgb, a * c.a * wave * air);
      }`,
  });

  const mesh = new T.InstancedMesh(shape, material, panels.length);
  const place = new T.Object3D();
  for (const [i, panel] of panels.entries()) {
    place.position.set(panel.x, panel.y, panel.z);
    place.scale.set(panel.width, panel.height, 1);
    place.rotation.set(
      panel.facing === 'flat' ? -Math.PI / 2 : 0,
      panel.facing === 'side' ? Math.PI / 2 : 0,
      0,
    );
    place.updateMatrix();
    mesh.setMatrixAt(i, place.matrix);
    tint.set([...panel.color, panel.strength], i * 4);
    kind[i] = panel.kind;
  }
  shape.setAttribute('tint', new T.InstancedBufferAttribute(tint, 4));
  shape.setAttribute('kind', new T.InstancedBufferAttribute(kind, 1));
  mesh.frustumCulled = false;
  return { mesh, tick: (now: number) => void (time.value = now) };
}
