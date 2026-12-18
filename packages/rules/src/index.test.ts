import { describe, expect, it } from 'vitest';
import { RULESET_VERSION } from './index.ts';

describe('rules package', () => {
  it('exposes the ruleset version it implements', () => {
    expect(RULESET_VERSION).toBe('0.1');
  });
});
