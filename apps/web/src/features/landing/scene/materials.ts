import * as T from 'three';

export const blue = 0x38bdf8;
export const violet = 0xa78bfa;
export const paleBlue = 0x9adfff;

/** Light only ever adds to what is behind it, so nothing has to be sorted by depth. */
const light = {
  transparent: true,
  depthWrite: false,
  blending: T.AdditiveBlending,
} as const;

export function glowTexture(): T.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d')!;
  const fade = pen.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, 'rgb(255 255 255)');
  fade.addColorStop(0.25, 'rgb(255 255 255 / 0.35)');
  fade.addColorStop(1, 'rgb(255 255 255 / 0)');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}

export function glow(map: T.Texture, color: number, size: number, opacity: number): T.Sprite {
  const sprite = new T.Sprite(new T.SpriteMaterial({ map, color, opacity, ...light }));
  sprite.scale.setScalar(size);
  return sprite;
}

export const edges = (shape: T.BufferGeometry, color: number, opacity: number) =>
  new T.LineSegments(
    new T.EdgesGeometry(shape),
    new T.LineBasicMaterial({ color, opacity, ...light }),
  );

/** Glass that is lit at its edge: bright where the surface turns away from the camera. */
export const glass = (face: number, rim: number, base: number, edge: number) =>
  new T.ShaderMaterial({
    ...light,
    side: T.DoubleSide,
    uniforms: {
      face: { value: new T.Color(face) },
      rim: { value: new T.Color(rim) },
      base: { value: base },
      edge: { value: edge },
    },
    vertexShader: `
      varying vec3 n, v;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        n = normalMatrix * normal;
        v = -p.xyz;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 face, rim;
      uniform float base, edge;
      varying vec3 n, v;
      void main() {
        float f = pow(1. - abs(dot(normalize(n), normalize(v))), 1.8);
        gl_FragColor = vec4(mix(face, rim, f), base + f * edge);
      }`,
  });

/** A line of light in the middle of a band, with a brighter spot that runs along it. */
export const lightLine = (color: number, time: { value: number }) =>
  new T.ShaderMaterial({
    ...light,
    side: T.DoubleSide,
    uniforms: { color: { value: new T.Color(color) }, time },
    vertexShader: `
      varying vec2 u;
      void main() {
        u = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float time;
      varying vec2 u;
      void main() {
        float d = abs(u.y * 2. - 1.);
        float line = 1. - smoothstep(.14, .26, d);
        float soft = pow(1. - d, 2.) * .45;
        float spot = pow(1. - abs(fract(u.x - time * .14) * 2. - 1.), 9.);
        vec3 hot = mix(color, vec3(1.), line * (.15 + .7 * spot));
        gl_FragColor = vec4(hot, (line * .85 + soft) * (.75 + spot));
      }`,
  });

/** The graphics card keeps these until they are given back. */
export function dispose(root: T.Object3D) {
  root.traverse((object) => {
    const { geometry, material } = object as Partial<T.Mesh>;
    geometry?.dispose();
    for (const one of [material ?? []].flat()) {
      for (const part of Object.values(one)) if (part instanceof T.Texture) part.dispose();
      one.dispose();
    }
  });
}
