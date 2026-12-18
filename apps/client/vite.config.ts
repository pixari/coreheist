import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';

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
  build: { target: 'es2023', chunkSizeWarningLimit: 2000 },
  define: {
    __BUILD__: JSON.stringify(`${commit()} ${new Date().toISOString().slice(0, 10)}`),
  },
});
