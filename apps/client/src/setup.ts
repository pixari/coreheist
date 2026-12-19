import { CARD_IDS, CLASS_IDS, GENERATED_PREFIX, isGenerated, MAP_POOL, RULES, validateDeck, validateSquad } from '@coreheist/rules';
import type { CardId, ClassId } from '@coreheist/rules';
import { randomDeck, randomSquad, Random } from '@coreheist/sim';
import { CLASS_NAMES, describeClass } from './input.ts';
import type { SessionConfig } from './session.ts';
import { CARD_NAMES, CARD_TEXT } from './text.ts';

export interface Choices {
  map: string;
  /** The Night modifier: sight −1, an attacker is seen until its next turn. */
  night: boolean;
  squad: ClassId[];
  deck: CardId[];
}

const MAPS = ['alpha', 'bravo'];

/** A generated map from the vetted pool. */
function newMap(rng: Random): string {
  return MAP_POOL.length ? rng.pick(MAP_POOL) : 'alpha';
}

/** How a map is named on screen. */
export function mapName(map: string): string {
  return isGenerated(map) ? `map #${map.slice(GENERATED_PREFIX.length)}` : map;
}

export function randomChoices(rng: Random): Choices {
  return { map: rng.next() < 0.5 ? newMap(rng) : rng.pick(MAPS), night: rng.next() < 0.25, squad: randomSquad(rng), deck: randomDeck(rng) };
}

export function toConfig(c: Choices, rng: Random): SessionConfig {
  return {
    seed: rng.int(2 ** 31),
    map: c.map,
    modifier: c.night ? 'night' : 'none',
    human: { squad: c.squad, deck: c.deck },
    bot: { squad: randomSquad(rng), deck: randomDeck(rng) },
  };
}

/** Why the choices cannot start a match, or null. */
export function problem(c: Choices): string | null {
  try {
    validateSquad(c.squad);
    validateDeck(c.deck);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

/** Draws the setup screen into `root` and calls `start` with the chosen setup. */
export function showSetup(
  root: HTMLElement,
  initial: Choices,
  rng: Random,
  start: (c: Choices) => void,
  online?: (c: Choices, roomId?: string) => void,
  joinId?: string,
): void {
  const c: Choices = { map: initial.map, night: initial.night, squad: [...initial.squad], deck: [...initial.deck] };
  const draw = (): void => {
    root.replaceChildren();
    root.hidden = false;
    root.append(
      el('h1', {}, 'CoreHeist'),
      el('p', {}, joinId
        ? 'You were invited to a match. Pick your squad and deck, then join. Each turn lasts 30 seconds.'
        : 'Steal the enemy core and bring it home. Play against the bot, or send a link to a friend. Prototype: shapes only.'),
    );

    root.append(el('h2', {}, 'Map'));
    const maps = el('div', { className: 'row' });
    for (const m of MAPS) {
      maps.append(el('button', { className: `choice${c.map === m ? ' on' : ''}`, onclick: () => { c.map = m; draw(); } }, m));
    }
    if (MAP_POOL.length) {
      const generated = isGenerated(c.map);
      maps.append(el('button', { className: `choice${generated ? ' on' : ''}`, title: 'A different generated map each time', onclick: () => { c.map = newMap(rng); draw(); } }, generated ? `${mapName(c.map)} ↻` : 'new map'));
    }
    root.append(maps);
    const light = el('div', { className: 'row' });
    for (const [night, label] of [[false, 'day'], [true, 'night']] as const) {
      light.append(el('button', { className: `choice${c.night === night ? ' on' : ''}`, title: night ? 'Everyone sees 1 tile less; whoever attacks is seen until their next turn' : 'Normal sight', onclick: () => { c.night = night; draw(); } }, label));
    }
    root.append(light);
    if (c.night) root.append(el('p', {}, 'Night: every unit sees 1 tile less. A unit that attacks gives itself away: the enemy sees it, wherever it goes, until its next turn.'));

    root.append(el('h2', {}, `Squad (${RULES.squadSize} units, at most ${RULES.maxSameClass} of a class)`));
    for (let i = 0; i < RULES.squadSize; i++) {
      const row = el('div', { className: 'row' });
      for (const cls of CLASS_IDS) {
        row.append(el('button', { className: `choice${c.squad[i] === cls ? ' on' : ''}`, title: describeClass(cls), onclick: () => { c.squad[i] = cls; draw(); } }, CLASS_NAMES[cls]));
      }
      root.append(row);
    }
    root.append(el('p', {}, CLASS_IDS.map(describeClass).join(' · ') + '. A carrier moves 1 less, except the Runner.'));

    const total = c.deck.length;
    root.append(el('h2', {}, `Deck (${total}/${RULES.deckSize} cards, at most ${RULES.maxCopies} copies)`));
    const grid = el('div', { className: 'deck-grid' });
    for (const card of CARD_IDS) {
      const n = c.deck.filter((x) => x === card).length;
      const minus = el('button', { disabled: n === 0, onclick: () => { c.deck.splice(c.deck.indexOf(card), 1); draw(); } }, '−');
      const plus = el('button', { disabled: n >= RULES.maxCopies || total >= RULES.deckSize, onclick: () => { c.deck.push(card); draw(); } }, '+');
      grid.append(el('div', { className: 'deck-card', title: CARD_TEXT[card] }, el('span', {}, CARD_NAMES[card]), el('span', { className: 'count' }, minus, String(n), plus)));
    }
    root.append(grid);

    const err = problem(c);
    root.append(el('p', { className: 'error' }, err ?? ''));
    const random = el('button', { onclick: () => { Object.assign(c, randomChoices(rng)); draw(); } }, 'Random everything');
    const go = el('button', { className: joinId ? '' : 'primary', disabled: err !== null, onclick: () => { root.hidden = true; start({ ...c }); } }, 'Play against the bot');
    go.id = 'start';
    const friend = online
      ? [el('button', { className: joinId ? 'primary' : '', disabled: err !== null, onclick: () => { root.hidden = true; online({ ...c }, joinId); } }, joinId ? 'Join the match' : 'Play a friend (link)')]
      : [];
    if (friend[0]) friend[0].id = joinId ? 'join' : 'friend';
    root.append(el('div', { className: 'actions' }, random, el('span', { className: 'row' }, go, ...friend)));
  };
  draw();
}

export { el };
