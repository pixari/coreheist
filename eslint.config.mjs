import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

const layers = ['app', 'screens', 'match', 'board', 'ui', 'platform'];
/** What each client layer may not import, besides the layers not listed as allowed. */
const allowed = {
  app: ['screens', 'match', 'board', 'ui', 'platform'],
  screens: ['match', 'board', 'ui', 'platform'],
  match: ['platform'],
  board: [],
  ui: [],
  platform: [],
};
const packagesBanned = {
  app: [],
  screens: [{ group: ['three', 'three/*'], message: 'Screens use the board layer, not three.js.' }],
  match: [{ group: ['three', 'three/*', 'preact', 'preact/*', 'lucide-preact'], message: 'The match layer has no DOM and no rendering.' }],
  board: [{ group: ['preact', 'preact/*', '@preact/*', '@colyseus/*', '@coreheist/sim'], message: 'The board draws a view; it has no UI components, network or bot.' }],
  ui: [{ group: ['three', 'three/*', '@colyseus/*', '@coreheist/sim', '@coreheist/server'], message: 'Design-system components get plain props.' }],
  platform: [{ group: ['three', 'three/*', 'preact', 'preact/*', '@preact/*', '@colyseus/*', '@coreheist/*'], message: 'Platform services know nothing about the game.' }],
};

function clientLayers() {
  return layers.map((layer) => {
    const banned = layers.filter((l) => l !== layer && !allowed[layer].includes(l));
    const patterns = [
      ...banned.map((l) => ({ group: [`**/${l}/**`, `../${l}/*`, `../../${l}/*`], message: `${layer}/ may not import ${l}/ (docs/architecture/client.md).` })),
      ...packagesBanned[layer],
    ];
    // The board reads the design tokens and nothing else from ui/.
    if (layer === 'board') patterns[banned.indexOf('ui')] = { group: ['**/ui/**', '!**/ui/tokens.ts'], message: 'board/ may import only ui/tokens.ts from ui/ (docs/architecture/client.md).' };
    const rules = { '@typescript-eslint/no-restricted-imports': ['error', { patterns }] };
    // Components may use the rules' types, never their logic.
    if (layer === 'ui') rules['@typescript-eslint/no-restricted-imports'][1].paths = [{ name: '@coreheist/rules', message: 'ui/ may import only types from the rules.', allowTypeImports: true }];
    return { files: [`apps/client/src/${layer}/**/*.{ts,tsx}`], rules };
  });
}

export default tseslint.config(
  { ignores: ['**/dist/**', '**/storybook-static/**', '**/__screenshots__/**', '**/node_modules/**', '.agents/**', '.claude/**'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { varsIgnorePattern: '^_', argsIgnorePattern: '^_' }],
    },
  },
  {
    // Tests set up exact situations and may assert that a thing exists.
    files: ['**/test/**/*.{ts,tsx}', '**/*.test.{ts,tsx}'],
    rules: { '@typescript-eslint/no-non-null-assertion': 'off' },
  },
  {
    // The rules package is pure: no I/O, no clock, no randomness of its own, no DOM.
    files: ['packages/rules/src/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', 'Date', 'setTimeout', 'setInterval', 'fetch', 'window', 'document'],
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Randomness comes from a seeded RNG passed in.' }],
      'no-restricted-imports': ['error', { patterns: ['node:*', 'fs', 'path'] }],
    },
  },

  // Client layers: see docs/architecture/client.md. Each layer imports only the layers below it.
  ...clientLayers(),
);
