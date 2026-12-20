import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from '@testing-library/preact';
import type { VNode } from 'preact';
import * as primitives from '../../src/ui/components/Primitives.stories.tsx';
import * as game from '../../src/ui/game/Game.stories.tsx';
import * as screens from '../../src/screens/Screens.stories.tsx';

/**
 * Visual snapshots of every design-system story and every screen at phone size. A change to how a component looks
 * fails here until the new image is reviewed and committed (`pnpm --filter @coreheist/client
 * test:visual --update`). Images live next to this file, in __screenshots__.
 */
const sets = { primitives, game };

/** A story module's stories (every export but the default meta), each drawn by its `render`. */
function storiesOf(module: Record<string, unknown>): [string, () => VNode][] {
  return Object.entries(module)
    .filter(([name]) => name !== 'default')
    .map(([name, story]) => [name, (story as { render: () => VNode }).render]);
}

afterEach(cleanup);

describe('design system looks', () => {
  for (const [set, stories] of Object.entries(sets)) {
    for (const [name, draw] of storiesOf(stories)) {
      it(`${set} / ${name}`, async () => {
        await page.viewport(390, 844);
        render(<div data-testid="frame" style={{ boxSizing: 'border-box', width: '390px', minHeight: '200px', padding: '16px', background: 'var(--colour-background)' }}>{draw()}</div>);
        await document.fonts.ready;
        await expect.element(page.getByTestId('frame')).toMatchScreenshot(`${set}-${name}`, {
          comparatorName: 'pixelmatch',
          comparatorOptions: { allowedMismatchedPixelRatio: 0.01 },
        });
      });
    }
  }
});

describe('screens look', () => {
  for (const [name, draw] of storiesOf(screens)) {
    it(name, async () => {
      await page.viewport(390, 844);
      // A transform makes the screen's fixed layout fill this phone-sized box instead of the page.
      render(<div data-testid="phone" style={{ position: 'relative', width: '390px', height: '844px', transform: 'translateZ(0)', overflow: 'hidden', background: 'var(--colour-background)' }}>{draw()}</div>);
      await document.fonts.ready;
      await expect.element(page.getByTestId('phone')).toMatchScreenshot(`screens-${name}`, {
        comparatorName: 'pixelmatch',
        comparatorOptions: { allowedMismatchedPixelRatio: 0.01 },
      });
    });
  }
});
