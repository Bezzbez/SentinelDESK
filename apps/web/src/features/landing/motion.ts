import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';
import { riseWords } from './bits/rise-words';
import { idle } from '@/lib/idle';
import { view } from './view';

gsap.registerPlugin(ScrollTrigger, SplitText);
// Not every panel has every kind of part.
gsap.config({ nullTargetWarn: false });

let resting = false;

/**
 * Everything on the landing page that moves with scrolling. It is loaded after the page, which is
 * complete without it. Returns the way to undo all of it.
 */
export function startStory(story: HTMLElement): () => void {
  // Someone came back to the landing page. The ticker wakes up by itself.
  if (resting) ScrollTrigger.enable();
  resting = false;
  const media = gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)', (context) => {
    let left = false;
    const lenis = new Lenis({ lerp: 0.1, anchors: true });
    const glide = (seconds: number) => lenis.raf(seconds * 1000);
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(glide);
    gsap.ticker.lagSmoothing(0);

    // The camera goes down the corridor. The hexagon opens at the finding and closes at the proof.
    gsap
      .timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          trigger: story,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
          invalidateOnRefresh: true,
        },
      })
      .to(view, { depth: 1, duration: 4 }, 0)
      .to(view, { open: 1, duration: 0.9, ease: 'power1.inOut' }, 1.1)
      .to(view, { open: 0, duration: 0.8, ease: 'power1.inOut' }, 3)
      .to(view, { sealed: 1, duration: 0.3 }, 3.7);

    // Only what is still to come. Something that is already being read must not start again.
    const arrive = (element: HTMLElement) => {
      if (element.getBoundingClientRect().top <= innerHeight) return;
      if (element.matches('h2')) riseWords(element);
      else risePanel(element);
    };
    // One after the other, so that the page never stands still for all of them.
    void (async () => {
      for (const element of gsap.utils.toArray<HTMLElement>('h2, [data-panel]', story)) {
        await idle();
        if (left) return;
        context.add(() => arrive(element));
      }
    })();

    return () => {
      left = true;
      gsap.ticker.remove(glide);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
      Object.assign(view, { depth: 0, open: 0, sealed: 0 });
    };
  });
  return () => {
    media.revert();
    // Both would go on looking at every picture on the sign-in page.
    ScrollTrigger.disable();
    gsap.ticker.sleep();
    resting = true;
  };
}

function risePanel(panel: HTMLElement) {
  const when = { trigger: panel, start: 'top 80%', once: true };
  gsap.from(panel, {
    opacity: 0,
    y: 28,
    duration: 0.7,
    ease: 'power3.out',
    scrollTrigger: when,
  });
  gsap.from(panel.querySelectorAll('[data-step]'), {
    opacity: 0,
    x: -14,
    duration: 0.45,
    stagger: 0.16,
    delay: 0.25,
    ease: 'power2.out',
    scrollTrigger: when,
  });
  gsap.from(panel.querySelectorAll('[data-grow]'), {
    scaleX: 0,
    transformOrigin: '0 50%',
    duration: 0.8,
    stagger: 0.35,
    delay: 0.35,
    ease: 'power2.inOut',
    scrollTrigger: when,
  });
}
