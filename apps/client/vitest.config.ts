import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vitest/config';
import { storybookTest } from '@storybook/addon-vitest/vitest-plugin';
import { playwright } from '@vitest/browser-playwright';
import viteConfig from './vite.config.ts';

const dir = path.dirname(fileURLToPath(import.meta.url));

/**
 * Two test projects (docs/architecture/client.md):
 * - unit: logic in Node, components in happy-dom (Testing Library);
 * - storybook: every story renders in a real browser and passes the accessibility checks;
 * - visual: every story's image at phone size matches its committed snapshot.
 */
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      projects: [
        { extends: true, test: { name: 'unit', include: ['test/**/*.test.{ts,tsx}'], exclude: ['test/visual/**'] } },
        // Snapshots are made by CI's browser; text renders a few percent differently elsewhere, so
        // this project runs only in CI (or with VISUAL=1).
        ...(process.env['CI'] || process.env['VISUAL'] ? [{
          extends: true as const,
          test: {
            name: 'visual',
            include: ['test/visual/**/*.test.tsx'],
            setupFiles: ['test/visual/setup.ts'],
            browser: { enabled: true, headless: true, provider: playwright({}), instances: [{ browser: 'chromium' as const }] },
          },
        }] : []),
        {
          extends: true,
          plugins: [storybookTest({ configDir: path.join(dir, '.storybook') })],
          test: {
            name: 'storybook',
            browser: { enabled: true, headless: true, provider: playwright({}), instances: [{ browser: 'chromium' }] },
          },
        },
      ],
    },
  }),
);
