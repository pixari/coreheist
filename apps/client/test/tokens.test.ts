import { describe, expect, it } from 'vitest';
import { colour, TOKENS, tokensCss } from '../src/ui/tokens.ts';
import { VAULT } from '../src/board/themes/vault.ts';

describe('design tokens', () => {
  it('become CSS custom properties', () => {
    const css = tokensCss();
    expect(css).toContain('--colour-own: #3f9bff;');
    expect(css).toContain('--colour-text-dim: #8b95a5;');
    expect(css).toContain('--space-2: 8px;');
    expect(css).toContain('--motion-base: 200ms;');
    expect(css).toContain(`--touch: ${TOKENS.touch}px;`);
  });

  it('give three.js numbers, and refuse colours that are not opaque', () => {
    expect(colour('own')).toBe(0x3f9bff);
    expect(() => colour('surface')).toThrow(/not an opaque/);
  });

  it('are where the board takes its colours from', () => {
    expect(VAULT.own).toBe(colour('own'));
    expect(VAULT.enemy).toBe(colour('enemy'));
    expect(VAULT.background).toBe(colour('background'));
  });
});
