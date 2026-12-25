import * as T from 'three';
import { idle } from '@/lib/idle';
import { createCorridor, floor } from './corridor';
import { createCrystal } from './crystal';
import { dispose, glow, glowTexture, violet } from './materials';

function lights() {
  const sky = new T.HemisphereLight(0xbcdcff, 0x10182c, 1.5);
  const sun = new T.DirectionalLight(0xffffff, 2.4);
  sun.position.set(-4, 7, 9);
  const low = new T.PointLight(violet, 60, 30);
  low.position.set(5, -2, 4);
  return [sky, sun, low];
}

/** Everything in the hall, built in steps. */
export async function createWorld() {
  const softLight = glowTexture();
  const pool = glow(softLight, 0x2f8ff0, 12, 0.4);
  pool.position.set(0, floor + 0.2, -0.5);
  pool.scale.y = 2.4;
  await idle();
  const crystal = createCrystal(softLight);
  await idle();
  const corridor = createCorridor();
  const group = new T.Group().add(...lights(), corridor.mesh, crystal.group, pool);
  return { group, crystal, corridor, dispose: () => dispose(group) };
}
export type World = Awaited<ReturnType<typeof createWorld>>;

export const createRenderer = (canvas: HTMLCanvasElement) =>
  new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });

/** One after the other, giving the page back whenever a few milliseconds have passed. */
async function inTurn<Thing>(things: Thing[], run: (thing: Thing) => void) {
  let started = performance.now();
  for (const thing of things) {
    run(thing);
    if (performance.now() - started < 8) continue;
    await idle();
    started = performance.now();
  }
}

/**
 * Hands the shaders and shapes to the graphics card. In the first picture of a scene all of them
 * would go there at once, and the page would stand still for as long as that takes.
 */
export async function warmUp(gl: T.WebGLRenderer, scene: T.Scene, camera: T.Camera) {
  // Asking for errors makes the browser wait for each shader. A broken one is found below.
  gl.debug.checkShaderErrors = false;
  const things: T.Object3D[] = [];
  scene.traverse((object) => {
    if ('material' in object) things.push(object);
  });
  await inTurn(things, (thing) => void gl.compile(thing, camera, scene));
  await gl.compileAsync(scene, camera);
  const context = gl.getContext();
  for (const { program } of gl.info.programs ?? [])
    if (!context.getProgramParameter(program as WebGLProgram, context.LINK_STATUS))
      throw new Error('This graphics card does not take one of the shaders.');

  await idle();
  for (const thing of things) thing.visible = false;
  await inTurn(things, (thing) => {
    thing.visible = true;
    gl.render(scene, camera);
    thing.visible = false;
  });
  for (const thing of things) thing.visible = true;
}
