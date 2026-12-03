// SQL for the licences and certificates the business holds (tables certificates & certificate_products).
// certificate_products links certificates(id) <-> products(id) cleanly with foreign keys.
// Lists never load the documents themselves (doc_data); only getDocument does.

const COLUMNS = `c.id, c.name, c.kind, c.number, c.issuer, c.issued_on::text AS issued_on, c.expires_on::text AS expires_on,
  coalesce((SELECT json_agg(p.slug ORDER BY p.sort_order, p.id)
    FROM certificate_products cp JOIN products p ON p.id = cp.product_id
    WHERE cp.certificate_id = c.id), '[]'::json) AS products,
  c.notes, c.doc_name, c.doc_type, octet_length(c.doc_data) AS doc_size, c.doc_updated_at, c.created_at, c.updated_at,
  (c.expires_on - (now() AT TIME ZONE 'Asia/Kolkata')::date) AS days_left`;

const toCertificate = r => r && ({
  id:String(r.id), name:r.name, kind:r.kind, number:r.number, issuer:r.issuer, issuedOn:r.issued_on, expiresOn:r.expires_on,
  products:r.products || [], notes:r.notes, daysLeft:r.days_left === null ? null : Number(r.days_left),
  document:r.doc_name ? { name:r.doc_name, type:r.doc_type, size:Number(r.doc_size), updatedAt:r.doc_updated_at } : null,
  createdAt:r.created_at, updatedAt:r.updated_at
});

async function syncProducts(conn, certificateId, slugs){
  await conn.query('DELETE FROM certificate_products WHERE certificate_id = $1', [certificateId]);
  if (slugs.length){
    await conn.query(
      'INSERT INTO certificate_products (certificate_id, product_id) SELECT $1, id FROM products WHERE slug = ANY($2) ON CONFLICT DO NOTHING',
      [certificateId, slugs]);
  }
}

// soonest to expire first; ones that never expire last
async function listCertificates(db){
  return (await db.query(`SELECT ${COLUMNS} FROM certificates c ORDER BY c.expires_on NULLS LAST, c.name`)).map(toCertificate);
}

async function getCertificate(db, id){
  return toCertificate(await db.one(`SELECT ${COLUMNS} FROM certificates c WHERE c.id = $1`, [id]));
}

async function insertCertificate(db, c){
  const id = await db.tx(async t => {
    const row = await t.one(
      `INSERT INTO certificates (name, kind, number, issuer, issued_on, expires_on, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      [c.name, c.kind, c.number, c.issuer, c.issuedOn, c.expiresOn, c.notes]);
    await syncProducts(t, row.id, c.products);
    return row.id;
  });
  return getCertificate(db, id);
}

async function updateCertificate(db, id, c){
  const updated = await db.tx(async t => {
    const row = await t.one(
      `UPDATE certificates SET name = $2, kind = $3, number = $4, issuer = $5, issued_on = $6, expires_on = $7,
         notes = $8, updated_at = now() WHERE id = $1 RETURNING id`,
      [id, c.name, c.kind, c.number, c.issuer, c.issuedOn, c.expiresOn, c.notes]);
    if (!row) return false;
    await syncProducts(t, id, c.products);
    return true;
  });
  return updated ? getCertificate(db, id) : null;
}

async function deleteCertificate(db, id){
  return !!await db.one('DELETE FROM certificates WHERE id = $1 RETURNING id', [id]);
}

async function saveDocument(db, id, { name, type, data }){
  const row = await db.one(
    'UPDATE certificates SET doc_name = $2, doc_type = $3, doc_data = $4, doc_updated_at = now(), updated_at = now() WHERE id = $1 RETURNING id',
    [id, name, type, data]);
  return row ? getCertificate(db, id) : null;
}

async function getDocument(db, id){
  const row = await db.one('SELECT doc_name, doc_type, doc_data FROM certificates WHERE id = $1 AND doc_data IS NOT NULL', [id]);
  return row && { name:row.doc_name, type:row.doc_type, data:Buffer.from(row.doc_data) };
}

// how many have run out, and how many run out within `days`
async function countExpiring(db, days){
  const row = await db.one(
    `SELECT count(*) FILTER (WHERE expires_on < today) AS expired,
            count(*) FILTER (WHERE expires_on >= today AND expires_on <= today + $1::int) AS expiring
     FROM certificates, (SELECT (now() AT TIME ZONE 'Asia/Kolkata')::date AS today) t`, [days]);
  return { expired:Number(row.expired), expiring:Number(row.expiring) };
}

export { listCertificates, getCertificate, insertCertificate, updateCertificate, deleteCertificate, saveDocument, getDocument, countExpiring };
