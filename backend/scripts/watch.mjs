// `npm run dev` (backend) and the root `npm run dev`: runs src/server.js and starts it again when the code changes, like
// `node --watch`, but only when a file really changes.
// Why not `node --watch`: on Windows, merely reading a file updates its last-access time and the system reports that as a
// change. Under `node --watch` a package loaded for the first time in the middle of a request (pg's native client,
// iconv-lite's tables), or an editor or a search opening a file, restarted the API mid-order (ECONNRESET at checkout).
// Here a restart needs a new size or modified time.
// Watched: backend/src and the website folders the backend imports (frontend/src/data, utils, seo); tests are ignored.
// And backend/.env: a changed setting restarts the server too.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync, watch } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const BACKEND = fileURLToPath(new URL('../', import.meta.url));
const ROOT = join(BACKEND, '..');
const DIRS = ['backend/src', 'frontend/src/data', 'frontend/src/utils', 'frontend/src/seo'].map(d => join(ROOT, d)).filter(d => existsSync(d));
const isCode = name => /\.(m?js|json|sql)$/.test(name) && !/\.test\.m?js$/.test(name);

// size and modified time of each watched file: a "change" that leaves both as they were is only a read
const stamps = new Map();
const stampOf = file => {
  try { const s = statSync(file); return `${s.mtimeMs}:${s.size}`; } catch { return null; }
};
for (const dir of DIRS) {
  for (const e of readdirSync(dir, { withFileTypes:true, recursive:true })) {
    if (e.isFile() && isCode(e.name)) stamps.set(join(e.parentPath, e.name), stampOf(join(e.parentPath, e.name)));
  }
}

const ENV = join(BACKEND, '.env');
if (existsSync(ENV)) stamps.set(ENV, stampOf(ENV));

let server = null, timer = null, stopping = false;

function run(){
  const child = spawn(process.execPath, ['src/server.js'], { cwd:BACKEND, stdio:'inherit' });
  child.on('exit', code => {
    if (server === child) server = null;
    if (stopping) return process.exit(code ?? 0);
    if (child.restart) return run();
    console.log(`Server stopped${code ? ` (exit code ${code})` : ''}. Save a change and it starts again.`);
  });
  server = child;
}

// the server with everything it started (on Windows a plain kill can leave a child running)
function end(child){
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { stdio:'ignore' });
  else child.kill('SIGTERM');
}

function restart(file){
  console.log(`Changed: ${relative(ROOT, file)}. Restarting the server.`);
  if (!server) return run();
  server.restart = true;
  end(server);
}

function changed(file){
  const stamp = stampOf(file);
  if (stamps.get(file) === stamp) return; // read, not written
  stamps.set(file, stamp);
  clearTimeout(timer);
  timer = setTimeout(() => restart(file), 200); // an editor's save can come as several events
}

const watchers = DIRS.map(dir => {
  const w = watch(dir, { recursive:true }, (type, name) => { if (name && isCode(name)) changed(join(dir, name)); });
  w.on('error', () => {});
  return w;
});
// backend/.env: its folder, as editors often save by replacing the file
const envWatch = watch(BACKEND, (type, name) => { if (name === '.env') changed(ENV); });
envWatch.on('error', () => {});
watchers.push(envWatch);

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    stopping = true;
    clearTimeout(timer);
    for (const w of watchers) w.close();
    if (server) end(server);
    else process.exit(0);
  });
}

run();
