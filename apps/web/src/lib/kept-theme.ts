/** What the server needs to know about the colors. How they change is in `theme.ts`. */
export type Theme = 'dark' | 'light';
/**
 * A cookie, and not local storage: the server reads it and sends the right colors with the first
 * byte, so nothing flashes and no script has to run before the page. It says nothing about anyone.
 */
export const themeCookie = 'theme';
export const toTheme = (kept: string | undefined): Theme => (kept === 'light' ? 'light' : 'dark');
/** For the bar of the browser on phones. The background of each theme in globals.css. */
export const barColor: Record<Theme, string> = { dark: '#080d18', light: '#e9eef6' };
