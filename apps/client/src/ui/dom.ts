/** Small DOM helpers shared by the page's modules. */

export const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** On a touch screen the texts say "tap" and drop keyboard shortcuts. */
export const TOUCH = window.matchMedia('(pointer: coarse)').matches;
export function forTouch(text: string): string {
  if (!TOUCH) return text;
  return text
    .replace(/ \((?:or )?press E\)/g, '')
    .replace(/,? ?Esc or the card again cancels\./, '. Tap the card again to cancel.')
    .replace(/\bClick/g, 'Tap')
    .replace(/\bclick/g, 'tap');
}

/** Builds an element with properties and children. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}
