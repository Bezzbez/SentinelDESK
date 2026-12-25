/**
 * Where the story is, from 0 to 1. GSAP writes it while someone scrolls, and the 3D scene reads it
 * for every picture. Without GSAP it stays at the beginning.
 */
export const view = {
  /** How far the camera has come. */
  depth: 0,
  /** The hexagon opens around the finding, and closes with the proof. */
  open: 0,
  sealed: 0,
};
