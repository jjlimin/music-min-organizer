import type { JSDOM } from 'jsdom'

// Vitest's jsdom environment exposes the JSDOM instance as a global. Its reconfigure() is the
// supported way to change window.location, which a page can't do by itself without navigating.
declare const jsdom: JSDOM

/** Pretend the app is served from `url` (e.g. a real domain instead of localhost). */
export function setPageUrl(url: string) {
  jsdom.reconfigure({ url })
}
