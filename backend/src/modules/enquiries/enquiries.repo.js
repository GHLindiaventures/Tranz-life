// SQL for messages from the website's contact form (table enquiries).
// Each handled/spam enquiry links directly to admin_id -> admins(id).
import { likeText } from '../../lib/sql.js';

const STATUSES = ['new', 'handled', 'spam'];

const toEnquiry = r => r && ({
  id:String(r.id), adminId:r.admin_id === null ? null : String(r.admin_id),
  name:r.name, email:r.email, topic:r.topic, message:r.message, status:r.status,
  handledBy:r.handled_by, handledAt:r.handled_at, createdAt:r.created_at
});

// the same message from the same email in the last few minutes (a double click or a resend): it is not saved again
async function recentDuplicate(db, { email, topic, message }, minutes = 2){
  return !!await db.one(
    `SELECT 1 FROM enquiries WHERE lower(email) = lower($1) AND topic = $2 AND message = $3
       AND created_at > now() - make_interval(mins => $4) LIMIT 1`, [email, topic, message, minutes]);
}

async function insertEnquiry(db, { name, email, topic, message }){
  return toEnquiry(await db.one(
    'INSERT INTO enquiries (name, email, topic, message) VALUES ($1, $2, $3, $4) RETURNING *', [name, email, topic, message]));
}

// one page, newest first. status: new | handled | spam | all; q: name, email, topic or message
async function searchEnquiries(db, { status = 'new', q = '' }, { limit, offset }){
  const where = [], params = [];
  if (STATUSES.includes(status)){ params.push(status); where.push(`status = $${params.length}`); }
  if (q){ params.push(likeText(q)); where.push(`(name ILIKE $${params.length} OR email ILIKE $${params.length} OR topic ILIKE $${params.length} OR message ILIKE $${params.length})`); }
  const sql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = await db.query(
    `SELECT * FROM enquiries ${sql} ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, offset]);
  const { n } = await db.one(`SELECT count(*) AS n FROM enquiries ${sql}`, params);
  return { enquiries:rows.map(toEnquiry), total:Number(n) };
}

async function countEnquiries(db){
  const row = await db.one(`SELECT count(*) AS all, ${STATUSES.map(s => `count(*) FILTER (WHERE status = '${s}') AS ${s}`).join(', ')} FROM enquiries`);
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v)]));
}

async function setEnquiryStatus(db, id, status, admin){
  const byName = typeof admin === 'string' ? admin : (admin?.name || '');
  const adminId = typeof admin === 'object' ? (admin?.id || null) : null;
  return toEnquiry(await db.one(
    `UPDATE enquiries SET status = $2,
       admin_id = CASE WHEN $2 = 'new' THEN NULL ELSE $4::bigint END,
       handled_by = CASE WHEN $2 = 'new' THEN '' ELSE $3 END,
       handled_at = CASE WHEN $2 = 'new' THEN NULL ELSE now() END
     WHERE id = $1 RETURNING *`, [id, status, byName, adminId]));
}

export { STATUSES, recentDuplicate, insertEnquiry, searchEnquiries, countEnquiries, setEnquiryStatus };
