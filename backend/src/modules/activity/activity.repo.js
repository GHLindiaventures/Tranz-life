// SQL for the activity log (table activity_log, migration 004).

async function insertActivity(db, admin, { action, entity, entityId = '', detail = {} }){
  await db.query(
    'INSERT INTO activity_log (admin_id, admin_name, action, entity, entity_id, detail) VALUES ($1, $2, $3, $4, $5, $6)',
    [admin?.id || null, admin?.name || '', action, entity, String(entityId).slice(0, 80), JSON.stringify(detail)]);
}

// one page of the log, newest first, and how many rows match in all
async function listActivity(db, { entity = '' }, { limit, offset }){
  const where = entity ? 'WHERE entity = $1' : '';
  const params = entity ? [entity] : [];
  const rows = await db.query(
    `SELECT id, admin_name, action, entity, entity_id, detail, created_at FROM activity_log ${where}
     ORDER BY id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`, [...params, limit, offset]);
  const { n } = await db.one(`SELECT count(*) AS n FROM activity_log ${where}`, params);
  return {
    rows:rows.map(r => ({ id:Number(r.id), by:r.admin_name, action:r.action, entity:r.entity, entityId:r.entity_id, detail:r.detail, at:r.created_at })),
    total:Number(n)
  };
}

export { insertActivity, listActivity };
