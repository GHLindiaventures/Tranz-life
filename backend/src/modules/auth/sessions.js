// Login sessions, for customers (30 days) and admin panel staff (12 hours).
// The browser keeps a random 64-character token; the database keeps only its SHA-256 hash in customer_sessions or admin_sessions.
import { createHash, randomBytes } from 'node:crypto';

const LIFETIME_HOURS = { customer:30 * 24, admin:12 };
const TOKEN = /^[a-f0-9]{64}$/;
const hash = token => createHash('sha256').update(token).digest('hex');

const TABLE = { customer:'customer_sessions', admin:'admin_sessions' };
const OWNER_COL = { customer:'customer_id', admin:'admin_id' };

// starts a session for a customer (ownerId: their customer id) or a staff member (ownerId: their admin id) and
// returns { token, maxAgeMs }; the token goes to the browser and is never stored
async function startSession(db, kind, ownerId){
  const token = randomBytes(32).toString('hex'), hours = LIFETIME_HOURS[kind];
  const table = TABLE[kind], col = OWNER_COL[kind];
  await db.query(`DELETE FROM ${table} WHERE expires_at <= now()`);
  await db.query(
    `INSERT INTO ${table} (${col}, token_hash, expires_at) VALUES ($1, $2, now() + make_interval(hours => $3))`,
    [ownerId, hash(token), hours]);
  return { token, maxAgeMs:hours * 3600e3 };
}

// the live session for this token, or null. Returns { customerId, adminId }.
async function findSession(db, kind, token){
  if (!TOKEN.test(token || '')) return null;
  const table = TABLE[kind], col = OWNER_COL[kind];
  const row = await db.one(`SELECT ${col} AS owner_id FROM ${table} WHERE token_hash = $1 AND expires_at > now()`, [hash(token)]);
  if (!row) return null;
  return { customerId:kind === 'customer' ? String(row.owner_id) : null, adminId:kind === 'admin' ? String(row.owner_id) : null };
}

async function endSession(db, token){
  if (!TOKEN.test(token || '')) return;
  const tokenHash = hash(token);
  await Promise.all([
    db.query('DELETE FROM customer_sessions WHERE token_hash = $1', [tokenHash]),
    db.query('DELETE FROM admin_sessions WHERE token_hash = $1', [tokenHash])
  ]);
}

// signs a staff member out everywhere (when their account is switched off or their password is reset)
async function endAdminSessions(db, adminId, exceptToken = null){
  await db.query('DELETE FROM admin_sessions WHERE admin_id = $1 AND token_hash <> $2', [adminId, exceptToken ? hash(exceptToken) : '']);
}

export { startSession, findSession, endSession, endAdminSessions };
