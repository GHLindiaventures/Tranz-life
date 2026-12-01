// `npm start`: builds the website with VITE_PAYMENT_API=/api and starts the unified TranzLife server
// (serving both the website and the /api backend + PostgreSQL database in one single Node.js execution).
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FRONTEND = fileURLToPath(new URL('../../frontend/', import.meta.url));
const BACKEND = fileURLToPath(new URL('../../backend/', import.meta.url));
const VITE = fileURLToPath(new URL('../../frontend/node_modules/vite/bin/vite.js', import.meta.url));
const skipBuild = process.argv.includes('--skip-build') || process.env.SKIP_BUILD === '1';

if (!existsSync(`${BACKEND}node_modules`)) {
  console.error('Missing backend dependencies. Run `npm run backend:install` first.');
  process.exit(1);
}

if (!skipBuild || !existsSync(`${FRONTEND}dist/index.html`)) {
  console.log('\n\x1b[36m[build]\x1b[0m Building website connected to /api...');
  const build = spawnSync(process.execPath, [VITE, 'build'], {
    cwd: FRONTEND,
    env: { ...process.env, VITE_PAYMENT_API: process.env.VITE_PAYMENT_API || '/api' },
    stdio: 'inherit'
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

console.log('\x1b[32m[server]\x1b[0m Starting unified frontend + backend server...\n');
process.chdir(BACKEND);
await import('../../backend/src/server.js');
