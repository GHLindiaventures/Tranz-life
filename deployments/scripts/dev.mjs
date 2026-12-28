// `npm run dev`: the backend (backend/) and the website (Next.js, frontend/) together, in one terminal.
// Each line is labelled [api] or [web]. Ctrl+C stops both, and if one of them stops, so does the other.
// The website talks to this backend: NEXT_PUBLIC_PAYMENT_API is /api (Next forwards /api to the backend's PORT), unless an
// .env file or the environment already sets it. Arguments go to Next: `npm run dev -- --port 5180`.
// `npm run dev:web` starts only the website (test mode, no backend); `npm run backend` only the backend.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const FRONTEND = fileURLToPath(new URL('../../frontend/', import.meta.url));
const BACKEND = fileURLToPath(new URL('../../backend/', import.meta.url));
const NEXT = fileURLToPath(new URL('../../frontend/node_modules/next/dist/bin/next', import.meta.url));

if (!existsSync(`${BACKEND}node_modules`)) {
  console.error('Missing backend dependencies. Run `npm run backend:install` first.');
  process.exit(1);
}
if (!existsSync(NEXT)) {
  console.error('Missing website dependencies. Run `npm run frontend:install` first.');
  process.exit(1);
}
const COLOURS = { api: '\x1b[35m', web: '\x1b[36m' };
const children = [];
let stopping = false;

// the settings in an .env file ({} when there is none)
function envFile(path) {
  try { return existsSync(path) ? parseEnv(readFileSync(path, 'utf8')) : {}; } catch (e) { return {}; }
}

// what the website needs to reach the backend, unless it is already set
function websiteEnv() {
  const files = ['.env', '.env.local', '.env.development', '.env.development.local'].map(f => envFile(FRONTEND + f));
  const set = key => process.env[key] !== undefined || files.some(f => f[key] !== undefined);
  const backendPort = process.env.PORT || envFile(BACKEND + '.env').PORT || '8787';
  return {
    ...(set('NEXT_PUBLIC_PAYMENT_API') ? {} : { NEXT_PUBLIC_PAYMENT_API: '/api' }),
    ...(set('PAYMENT_PORT') ? {} : { PAYMENT_PORT: backendPort })
  };
}

// writes a child's output line by line, each with its label
function label(name, stream, out) {
  let rest = '';
  stream.setEncoding('utf8');
  stream.on('data', chunk => {
    const lines = (rest + chunk).split(/\r?\n/);
    rest = lines.pop();
    for (const line of lines) out.write(`${COLOURS[name]}[${name}]\x1b[0m ${line}\n`);
  });
  stream.on('end', () => { if (rest) out.write(`${COLOURS[name]}[${name}]\x1b[0m ${rest}\n`); });
}

function start(name, args, { cwd, env = {}, stdin = 'ignore' }) {
  const child = spawn(process.execPath, args, { cwd, env: { ...process.env, FORCE_COLOR: '1', ...env }, stdio: [stdin, 'pipe', 'pipe'] });
  label(name, child.stdout, process.stdout);
  label(name, child.stderr, process.stderr);
  child.on('exit', code => {
    if (!stopping) console.log(`${COLOURS[name]}[${name}]\x1b[0m stopped${code ? ` (exit code ${code})` : ''}, so everything stops.`);
    stopAll(code ?? 0);
  });
  children.push(child);
}

// stops every child with everything it started (on Windows a plain kill would leave the backend's own server running)
function stopAll(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    else child.kill('SIGTERM');
  }
  process.exitCode = code;
}

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => stopAll(0));
process.on('disconnect', () => stopAll(0)); // started by another program that has gone away

const backendPort = process.env.PORT || envFile(BACKEND + '.env').PORT || '8787';
console.log('\n\x1b[1m\x1b[32m✔ TranzLife Integrated Dev Server Starting (Frontend + Backend)...\x1b[0m');
console.log('  ➜ \x1b[36mWebsite:\x1b[0m     http://localhost:5173/');
console.log('  ➜ \x1b[35mAdmin Panel:\x1b[0m http://localhost:5173/admin');
console.log(`  ➜ \x1b[33mBackend API:\x1b[0m http://localhost:${backendPort}/api\n`);

// backend/scripts/watch.mjs, not `node --watch`: on Windows a file that is only read counted as changed and restarted the
// API in the middle of an order
start('api', ['scripts/watch.mjs'], { cwd: BACKEND, env: { API_ONLY: 'true', WEB_URL: 'http://localhost:5173' } });
start('web', [NEXT, 'dev', '--webpack', '-p', '5173', ...process.argv.slice(2)], { cwd: FRONTEND, env: websiteEnv(), stdin: 'inherit' });
