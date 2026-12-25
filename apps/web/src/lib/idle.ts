/**
 * Waits until the browser has nothing better to do. Work that is cut up with this never keeps
 * anyone from scrolling or typing for longer than its longest step.
 */
export const idle = (atMost = 500) =>
  new Promise<void>((done) => {
    // Safari has no idle time to ask for.
    if ('requestIdleCallback' in window) requestIdleCallback(() => done(), { timeout: atMost });
    else setTimeout(done, 30);
  });

/** Waits until the whole page has loaded and is on the screen. In a hidden tab it is not. */
export async function painted() {
  if (document.readyState !== 'complete')
    await new Promise((done) => addEventListener('load', done, { once: true }));
  // The second one comes after what the first one was about to show.
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
}
