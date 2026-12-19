/** Panels over the board that hold no match state: the rules, and the fields of a note. */
import { $, el } from '../ui/dom.ts';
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

export function rulesPanel(): void {
  const root = $('rules');
  root.replaceChildren(
    el('h1', {}, 'How to play'),
    el('ul', { className: 'rules-text' },
      ...[
        'Win by carrying the enemy core (the orange gem) onto one of your base tiles (blue, on the left).',
        'In your turn, each unit may move and then attack or pass the core. Select another unit to finish the current one.',
        'You see only what your units see. Dark tiles are fog. Orange rings are where an enemy was last seen.',
        'Attacks hit an adjacent enemy for 1, +1 if the enemy did not see your unit at the start of your turn (surprise).',
        'A downed unit skips one turn and comes back at base. From turn 10 on, downed units do not come back.',
        'From turn 9, each side sees the enemy carrier wherever it is. After 16 turns each, the match is a draw.',
        'One card per turn. You draw one card each turn and may hold five.',
        'Low obstacles (sand-coloured crates with a bright rim) can be climbed; the tall dark blocks are walls. Climbing costs two steps. From up there a unit sees 2 tiles farther and over walls, and enemies see it over walls too.',
        'Leap: a unit that starts on high ground can jump down up to 2 tiles (orange) instead of moving; its attack right after counts as a surprise. Click an enemy in reach to leap and strike.',
        'Terminals (glowing cyan tiles): each of your units standing on one at the end of your turn draws you a card.',
        'Runner: slips through enemies (it costs one extra step each, and not while carrying the core).',
        'Guardian: instead of attacking, shoves an adjacent enemy one tile back. A shoved carrier drops the core.',
        'Scout: once per turn, for free, marks an enemy it sees. Your attacks on that enemy this turn are surprise attacks (+1).',
      ].map((t) => el('li', {}, t)),
    ),
    el('h2', {}, 'Camera and keys'),
    el('ul', { className: 'rules-text' },
      ...[
        'Drag the board to turn it (one finger on a phone or a trackpad). Pinch or scroll to zoom. A two-finger sideways swipe on a trackpad also turns it.',
        '← → or Q W turn the board, ↑ ↓ tilt it, + − zoom, R goes back to the starting view.',
        '1 2 3 select a unit, E ends the turn, Esc cancels a choice.',
      ].map((t) => el('li', {}, t)),
    ),
    el('div', { className: 'actions' }, el('span'), el('button', { className: 'primary', onclick: () => { root.hidden = true; } }, 'Close')),
  );
  root.hidden = false;
}
