import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { tokensCss } from './src/ui/tokens.ts';

/**
 * The owner's Umami page analytics (cookieless, self-hosted), added to production builds only.
 * `data-domains` keeps local runs, tests and previews out of the numbers. The CSP in server/serve.ts
 * allows this origin.
 */
function analytics(): Plugin {
  return {
    name: 'coreheist-analytics',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'script',
        attrs: { defer: true, src: 'https://analytics.pixari.dev/script.js', 'data-website-id': 'cbe15f0c-a7c3-4545-ba02-a0731cdb4e77', 'data-domains': 'coreheist.com' },
        injectTo: 'head',
      },
    ],
  };
}

/** Serves the design tokens as CSS: `import 'virtual:tokens.css'`. */
function tokens(): Plugin {
  const id = 'virtual:tokens.css';
  return {
    name: 'coreheist-tokens',
    resolveId: (source) => (source === id ? `\0${id}` : null),
    load: (resolved) => (resolved === `\0${id}` ? tokensCss() : null),
  };
}

function commit(): string {
  // Coolify passes the commit as SOURCE_COMMIT; the build context may have no .git.
  const fromEnv = process.env['SOURCE_COMMIT'];
  if (fromEnv) return fromEnv.slice(0, 7);
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

export default defineConfig({
  // Relative asset paths, so the build works from any folder or static host.
  base: './',
  plugins: [preact(), tokens(), analytics()],
  build: { target: 'es2023', chunkSizeWarningLimit: 2000 },
  define: {
    __BUILD__: JSON.stringify(`${commit()} ${new Date().toISOString().slice(0, 10)}`),
  },
});
