import { gsap } from 'gsap';
import { SplitText } from 'gsap/SplitText';

/**
 * The words of a title rise one after the other when it scrolls into view. Adapted from "Split
 * Text" of React Bits (THIRD-PARTY-NOTICES.md). Unlike the original, the text is in the page from
 * the start and is only hidden once this runs, so nobody has to wait for a script to read it.
 */
export function riseWords(title: HTMLElement) {
  SplitText.create(title, {
    type: 'words',
    onSplit: ({ words }) =>
      gsap.from(words, {
        opacity: 0,
        yPercent: 60,
        duration: 0.7,
        stagger: 0.05,
        ease: 'power3.out',
        scrollTrigger: { trigger: title, start: 'top 82%', once: true },
      }),
  });
}
