// The database connection. The database is PostgreSQL:
//   live:           DATABASE_URL points at a hosted Postgres (Neon, Supabase, AWS RDS, …), through the `pg` driver
//   your computer:  either DATABASE_URL points at a PostgreSQL installed on this computer (localhost, the one pgAdmin
//                   shows; its database is created the first time if it is missing), or there is no DATABASE_URL and
//                   the same Postgres runs inside Node (PGlite), saved in backend/.data/db
//   tests:          PGlite in memory, fresh for each test file
// Whichever it is, the rest of the backend sees the same four functions:
//   db.query(sql, params) -> array of rows
//   db.one(sql, params)   -> the first row, or null
//   db.exec(sql)          -> runs several statements (migrations)
//   db.tx(async t => …)   -> runs the callback in one transaction; `t` has query/one/exec too
//   db.close()
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const THIS_COMPUTER = new Set(['localhost', '127.0.0.1', '[::1]']);
const DB_NAME = /^[A-Za-z0-9_-]{1,63}$/;

// wraps anything with a pg-style query(sql, params) -> { rows }
const runner = conn => ({
  query:async (sql, params = []) => (await conn.query(sql, params)).rows,
  one:async (sql, params = []) => (await conn.query(sql, params)).rows[0] ?? null
});

// A PostgreSQL on this computer whose database does not exist yet ("database … does not exist"): creates it, by
// connecting to the server's own "postgres" database with the same user. Returns false for any other server: a hosted
// database is never created from here.
async function createLocalDatabase(pg, url, log){
  const target = new URL(url);
  const name = decodeURIComponent(target.pathname.slice(1));
  if (!THIS_COMPUTER.has(target.hostname) || !DB_NAME.test(name)) return false;
  const admin = new URL(url);
  admin.pathname = '/postgres';
  const client = new pg.Client({ connectionString:admin.toString() });
  await client.connect();
  try { await client.query(`CREATE DATABASE "${name}"`); }
  catch(err){ if (err.code !== '42P04') throw err; } // 42P04: someone else just created it
  finally { await client.end(); }
  log.info(`[db] created the database "${name}" on this computer's PostgreSQL`);
  return true;
}

// Builds node-postgres Pool options. Supabase direct and pooler hosts require TLS and reject Node's default CA chain
// unless SSL is enabled cleanly without strict verify-full (unless sslmode=verify-full or sslrootcert is explicit).
function pgPoolConfig(url){
  try {
    const parsed = new URL(url);
    if (THIS_COMPUTER.has(parsed.hostname)) return { connectionString:url, max:5 };
    const sslMode = parsed.searchParams.get('sslmode');
    if (sslMode === 'disable' || sslMode === 'verify-full' || parsed.searchParams.has('sslrootcert')) {
      return { connectionString:url, max:5, idleTimeoutMillis:20000, keepAlive:true };
    }
    if (parsed.hostname.endsWith('.supabase.co') || parsed.hostname.endsWith('.supabase.com')) {
      parsed.searchParams.delete('sslmode');
      return { connectionString:parsed.toString(), max:5, idleTimeoutMillis:20000, keepAlive:true, ssl:{ rejectUnauthorized:false } };
    }
  } catch (_) {}
  return { connectionString:url, max:5, idleTimeoutMillis:20000, keepAlive:true };
}

async function connectPostgres(url, log){
  const { default:pg } = await import('pg');
  const pool = new pg.Pool(pgPoolConfig(url));
  pool.on('error', err => (log?.warn || console.warn)('[db] idle postgres client error:', err.message));
  try { await pool.query('SELECT 1'); }
  catch(err){
    if (err.code !== '3D000' || !await createLocalDatabase(pg, url, log)) { await pool.end(); throw err; }
  }
  return {
    kind:'postgres',
    ...runner(pool),
    exec:sql => pool.query(sql),
    async tx(fn){
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const out = await fn({ ...runner(client), exec:sql => client.query(sql) });
        await client.query('COMMIT');
        return out;
      } catch(err){
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally { client.release(); }
    },
    close:() => pool.end()
  };
}

async function connectLocal(dir){
  const { PGlite } = await import('@electric-sql/pglite');
  if (dir) mkdirSync(dirname(dir), { recursive:true }); // PGlite makes the folder itself, but not its parent (backend/.data)
  const pg = dir ? new PGlite(dir) : new PGlite();
  await pg.waitReady;
  return {
    kind:dir ? 'local' : 'memory',
    ...runner(pg),
    exec:sql => pg.exec(sql),
    tx:fn => pg.transaction(t => fn({ ...runner(t), exec:sql => t.exec(sql) })),
    close:() => pg.close()
  };
}

// { url } for a Postgres server, { dir } for a local one saved on disk, {} for one in memory (tests)
function connectDb({ url = '', dir = '', log = console } = {}){
  return url ? connectPostgres(url, log) : connectLocal(dir);
}

export { connectDb, pgPoolConfig };
