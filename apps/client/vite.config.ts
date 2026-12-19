import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { tokensCss } from './src/ui/tokens.ts';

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
  plugins: [preact(), tokens()],
  build: { target: 'es2023', chunkSizeWarningLimit: 2000 },
  define: {
    __BUILD__: JSON.stringify(`${commit()} ${new Date().toISOString().slice(0, 10)}`),
  },
});
