// `npm run deploy`: builds frontend/ into frontend/dist, packages Vercel Build Output API v3
// inside deployments/vercel/.vercel/output (with all clean URLs, headers, and /admin rewrites),
// and deploys live to Vercel production.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const FRONTEND = fileURLToPath(new URL('../../frontend/', import.meta.url));
const VERCEL_DIR = fileURLToPath(new URL('../vercel/', import.meta.url));
const OUTPUT_DIR = fileURLToPath(new URL('../vercel/.vercel/output/', import.meta.url));
const STATIC_DIR = fileURLToPath(new URL('../vercel/.vercel/output/static/', import.meta.url));
const VITE = fileURLToPath(new URL('../../frontend/node_modules/vite/bin/vite.js', import.meta.url));

const previewOnly = process.argv.includes('--preview');

console.log('\n\x1b[36m[1/3]\x1b[0m Building frontend...');
const build = spawnSync(process.execPath, [VITE, 'build'], {
  cwd: FRONTEND,
  stdio: 'inherit'
});
if (build.status !== 0) process.exit(build.status ?? 1);

console.log('\x1b[36m[2/3]\x1b[0m Preparing Vercel prebuilt output...');
rmSync(STATIC_DIR, { recursive: true, force: true });
mkdirSync(OUTPUT_DIR, { recursive: true });
cpSync(`${FRONTEND}dist`, STATIC_DIR, { recursive: true });

writeFileSync(`${OUTPUT_DIR}config.json`, JSON.stringify({
  version: 3,
  routes: [
    { src: '^/assets/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '^/(.*)\\.html$', headers: { 'cache-control': 'public, max-age=0, must-revalidate' }, continue: true },
    { handle: 'filesystem' },
    { src: '^/admin/assets/(.*)$', dest: '/assets/$1' },
    { src: '^/admin(?:/.*)?$', dest: '/admin.html' },
    { src: '^/products(?:/.*)?$', dest: '/products.html' },
    { src: '^/product-details(?:/.*)?$', dest: '/product-details.html' },
    { src: '^/account(?:/.*)?$', dest: '/account.html' }
  ]
}, null, 2) + '\n');

console.log(`\x1b[32m[3/3]\x1b[0m Deploying to Vercel (${previewOnly ? 'preview' : 'production'})...`);
const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const args = ['vercel', 'deploy', '--prebuilt', ...(previewOnly ? [] : ['--prod']), '--yes'];
const deploy = spawnSync(npxCmd, args, {
  cwd: VERCEL_DIR,
  env: process.env,
  stdio: 'inherit',
  shell: process.platform === 'win32'
});
process.exit(deploy.status ?? 1);
