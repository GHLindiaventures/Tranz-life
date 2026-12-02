// Copies everything in this computer's database (the one backend/.env uses) into the live database, so the live site
// shows the same products, prices, stock, photos, staff, customers, orders and enquiries as localhost.
//
//   TARGET_DATABASE_URL=<live connection string> npm run copy-data           shows what would be copied
//   TARGET_DATABASE_URL=<live connection string> npm run copy-data -- --yes  replaces the live data with this computer's
//
// Stop the local backend (npm run dev) first. The live data is replaced, not merged: whatever is only in the live
// database (an order placed on the live site, say) is lost, so run it before the live shop takes orders.
// Logins are not copied (sessions and one-time codes): everyone signs in again on the live site.
import { pathToFileURL } from 'node:url';

const SKIP = new Set(['schema_migrations', 'customer_sessions', 'admin_sessions', 'otp_requests', 'otp_codes']);
const BATCH_ROWS = 100;
const BATCH_BYTES = 4 * 1024 * 1024;

// the tables, each after the tables it points at (foreign keys), so every row's parent is copied first
async function tablesInOrder(db){
  const tables = (await db.query(`SELECT table_name AS name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY table_name`)).map(r => r.name);
  const links = await db.query(`SELECT c.conrelid::regclass::text AS child, c.confrelid::regclass::text AS parent
    FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE c.contype = 'f' AND n.nspname = 'public'`);
  const parents = new Map(tables.map(t => [t, new Set()]));
  for (const { child, parent } of links) if (child !== parent) parents.get(child)?.add(parent);
  const ordered = [], seen = new Set();
  const visit = t => {
    if (seen.has(t)) return;
    seen.add(t);
    for (const p of parents.get(t) || []) visit(p);
    ordered.push(t);
  };
  tables.forEach(visit);
  return ordered;
}

async function columnsOf(db, table){
  return db.query(`SELECT column_name AS name, data_type AS type, is_identity = 'YES' AS identity, is_generated = 'ALWAYS' AS generated
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position`, [table]);
}

const ident = name => `"${name.replaceAll('"', '""')}"`;

// a value as the pg driver must send it: json as text (the driver would turn a JS array into a Postgres array),
// bytes as a Buffer (PGlite hands back a plain Uint8Array)
function prepare(value, type){
  if (value === null || value === undefined) return null;
  if (type === 'json' || type === 'jsonb') return JSON.stringify(value);
  if (value instanceof Uint8Array && !Buffer.isBuffer(value)) return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
  return value;
}

const sizeOf = v => (v == null ? 0 : v instanceof Uint8Array ? v.byteLength : String(v).length);

async function copyTable(from, to, table){
  const cols = (await columnsOf(to, table)).filter(c => !c.generated);
  if (!cols.length) return 0;
  const names = cols.map(c => ident(c.name)).join(', ');
  const rows = await from.query(`SELECT ${names} FROM ${ident(table)}`);
  const overriding = cols.some(c => c.identity) ? ' OVERRIDING SYSTEM VALUE' : '';
  // ::text::jsonb: the value arrives as text and Postgres reads it as JSON
  const cast = c => (c.type === 'json' || c.type === 'jsonb' ? `::text::${c.type}` : '');

  let batch = [], bytes = 0;
  const flush = async () => {
    if (!batch.length) return;
    const params = [];
    const values = batch.map(row => `(${cols.map(c => {
      params.push(prepare(row[c.name], c.type));
      return `$${params.length}${cast(c)}`;
    }).join(', ')})`);
    await to.query(`INSERT INTO ${ident(table)} (${names})${overriding} VALUES ${values.join(', ')}`, params);
    batch = []; bytes = 0;
  };
  for (const row of rows){
    batch.push(row);
    bytes += cols.reduce((n, c) => n + sizeOf(row[c.name]), 0);
    if (batch.length >= BATCH_ROWS || bytes >= BATCH_BYTES) await flush();
  }
  await flush();

  // the next new row continues after the copied ids
  for (const c of cols.filter(col => col.identity)){
    await to.query(`SELECT setval(pg_get_serial_sequence($1, $2), COALESCE((SELECT max(${ident(c.name)}) FROM ${ident(table)}), 0) + 1, false)`,
      [table, c.name]);
  }
  return rows.length;
}

async function countRows(db, tables){
  const out = {};
  for (const t of tables) out[t] = Number((await db.one(`SELECT count(*) AS n FROM ${ident(t)}`)).n);
  return out;
}

// copies `from` into `to` (both already migrated to the same tables); without `apply` it only counts
async function copyData(from, to, { apply = false, log = console } = {}){
  const tables = (await tablesInOrder(to)).filter(t => !SKIP.has(t));
  const before = { here:await countRows(from, tables), live:await countRows(to, tables) };
  if (!apply) return { tables, before, copied:null };
  const copied = await to.tx(async t => {
    // every copied table and every login table, emptied together (CASCADE: whatever points at them)
    const all = [...tables, ...[...SKIP].filter(s => s !== 'schema_migrations')];
    const existing = new Set(await tablesInOrder(t));
    await t.exec(`TRUNCATE ${all.filter(x => existing.has(x)).map(ident).join(', ')} CASCADE`);
    const n = {};
    for (const table of tables){
      n[table] = await copyTable(from, t, table);
      log.info(`  ${table}: ${n[table]} row(s)`);
    }
    return n;
  });
  return { tables, before, copied };
}

// `npm run copy-data`
if (import.meta.url === pathToFileURL(process.argv[1] || '').href){
  const { loadSettings } = await import('../config.js');
  const { connectDb } = await import('./index.js');
  const { migrate } = await import('./migrate.js');
  const apply = process.argv.includes('--yes');
  const config = loadSettings();
  const target = String(process.env.TARGET_DATABASE_URL || '').trim();
  if (!target){
    console.error('Set TARGET_DATABASE_URL to the live database\'s connection string (Vercel → Storage, or Neon → Connect).');
    process.exit(1);
  }
  if (target === config.databaseUrl){
    console.error('TARGET_DATABASE_URL is the same database backend/.env uses. Nothing to copy.');
    process.exit(1);
  }
  const from = await connectDb({ url:config.databaseUrl, dir:config.localDbDir });
  const to = await connectDb({ url:target });
  try {
    await migrate(from);
    await migrate(to);
    const { tables, before, copied } = await copyData(from, to, { apply });
    const host = new URL(target).hostname;
    if (!copied){
      console.log(`Rows on this computer → rows now in the live database (${host}):`);
      for (const t of tables) console.log(`  ${t.padEnd(22)} ${String(before.here[t]).padStart(6)} → ${before.live[t]}`);
      console.log('\nNothing changed yet. Add --yes to replace the live data with this computer\'s.');
    } else {
      console.log(`Done: the live database (${host}) now has this computer's data. Everyone signs in again on the live site.`);
    }
  } finally {
    await from.close();
    await to.close();
  }
}

export { copyData };
