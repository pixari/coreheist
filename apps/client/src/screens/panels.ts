/** The fields of a note during a match (the remark panel). Goes with the match HUD in migration step 4. */
import { el } from '../ui/dom.ts';
import { TAGS } from '../match/notes.ts';
import type { Tag } from '../match/notes.ts';

/** Fun 1–5, tags and a sentence: the parts shared by the end-of-match note and a remark. */
export function noteFields(): { node: HTMLElement; read: () => { fun?: number; tags: Tag[]; text?: string } } {
  let fun: number | undefined;
  const tags = new Set<Tag>();
  const funRow = el('div', { className: 'row' }, 'Fun:');
  const funButtons = [1, 2, 3, 4, 5].map((n) => {
    const b = el('button', { className: 'choice', onclick: () => { fun = n; funButtons.forEach((x, i) => x.classList.toggle('on', i + 1 === n)); } }, String(n));
    return b;
  });
  funRow.append(...funButtons);
  const tagRow = el('div', { className: 'row' });
  for (const t of TAGS) {
    const b = el('button', { className: 'choice', onclick: () => { if (tags.has(t)) tags.delete(t); else tags.add(t); b.classList.toggle('on', tags.has(t)); } }, t);
    tagRow.append(b);
  }
  const text = el('textarea', { rows: 2, placeholder: 'Anything else? (optional)', className: 'note-text' });
  text.id = 'note-text';
  return {
    node: el('div', { className: 'note' }, funRow, tagRow, text),
    read: () => ({ ...(fun ? { fun } : {}), tags: [...tags], ...(text.value.trim() ? { text: text.value.trim() } : {}) }),
  };
}
