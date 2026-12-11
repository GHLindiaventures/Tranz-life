// SQL for verified product reviews (one per customer per product, linked to a delivered order item).
import { likeText } from '../../lib/sql.js';

const ALL_REVIEWS_CTE = `WITH all_reviews AS (
  SELECT
    'product'::text AS kind,
    r.id::text AS id,
    o.order_ref,
    o.customer_id,
    coalesce(nullif(c.name, ''), o.ship_name) AS customer_name,
    coalesce(nullif(c.phone, ''), o.ship_phone) AS customer_phone,
    p.slug AS product_slug,
    p.name AS product_name,
    r.rating,
    r.title,
    r.comment,
    r.updated_at AS at
  FROM product_reviews r
  JOIN products p ON p.id = r.product_id
  JOIN orders o ON o.id = r.order_id
  LEFT JOIN customers c ON c.id = r.customer_id
  UNION ALL
  SELECT
    'order'::text AS kind,
    o.order_ref AS id,
    o.order_ref,
    o.customer_id,
    coalesce(nullif(c.name, ''), o.ship_name) AS customer_name,
    coalesce(nullif(c.phone, ''), o.ship_phone) AS customer_phone,
    ''::text AS product_slug,
    ''::text AS product_name,
    o.order_rating AS rating,
    ''::text AS title,
    o.order_review AS comment,
    coalesce(o.order_reviewed_at, o.created_at) AS at
  FROM orders o
  LEFT JOIN customers c ON c.id = o.customer_id
  WHERE o.order_rating IS NOT NULL
)`;
const toOrderReview = r => ({
  productId:r.product_slug || String(r.product_id), rating:r.rating, title:r.title, comment:r.comment,
  createdAt:r.created_at, updatedAt:r.updated_at
});

const authorLabel = name => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'TranzLife Customer';
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
};

async function findOrderReviews(db, rows){
  const customerIds = [...new Set(rows.map(r => r.customer_id).filter(v => v !== null && v !== undefined))];
  if (!customerIds.length) return [];
  return db.query(
    `SELECT r.customer_id, r.order_id, r.product_id, p.slug AS product_slug, r.rating, r.title, r.comment, r.created_at, r.updated_at
     FROM product_reviews r
     JOIN products p ON p.id = r.product_id
     WHERE r.customer_id = ANY($1)
     ORDER BY r.created_at`,
    [customerIds]);
}

async function upsertOrderReview(db, { orderRef, productId: productSlug, customerId, rating, title, comment }){
  const row = await db.one(
    `INSERT INTO product_reviews (order_id, product_id, customer_id, rating, title, comment)
     SELECT o.id, p.id, $3, $4, $5, $6
     FROM orders o
     JOIN products p ON p.slug = $2
     WHERE o.order_ref = $1
     ON CONFLICT (customer_id, product_id)
     DO UPDATE SET order_id = EXCLUDED.order_id, rating = EXCLUDED.rating, title = EXCLUDED.title, comment = EXCLUDED.comment, updated_at = now()
     RETURNING product_id, rating, title, comment, created_at, updated_at`,
    [orderRef, productSlug, customerId, rating, title, comment]);
  return row && toOrderReview({ ...row, product_slug: productSlug });
}

async function listProductReviews(db, productSlug, limit = 50){
  const [summaryRow, rows] = await Promise.all([
    db.one(
      `SELECT count(*)::int AS count, coalesce(round(avg(r.rating)::numeric, 1), 0)::float AS average
       FROM product_reviews r JOIN products p ON p.id = r.product_id WHERE p.slug = $1`,
      [productSlug]),
    db.query(
      `SELECT r.id, r.rating, r.title, r.comment, r.created_at, r.updated_at,
         coalesce(nullif(c.name, ''), o.ship_name) AS customer_name
       FROM product_reviews r
       JOIN products p ON p.id = r.product_id
       JOIN customers c ON c.id = r.customer_id
       JOIN orders o ON o.id = r.order_id
       WHERE p.slug = $1
       ORDER BY r.updated_at DESC
       LIMIT $2`,
      [productSlug, limit])
  ]);
  return {
    summary:{ count:Number(summaryRow?.count || 0), average:Number(summaryRow?.average || 0) },
    reviews:rows.map(r => ({
      id:String(r.id), rating:r.rating, title:r.title, comment:r.comment,
      authorName:authorLabel(r.customer_name), verifiedPurchase:true,
      createdAt:r.created_at, updatedAt:r.updated_at
    }))
  };
}

async function listAdminReviews(db, { kind = 'all', rating = 0, q = '', product = '', limit = 30, offset = 0 } = {}){
  const where = [], params = [];
  const add = (sql, value) => { params.push(value); where.push(sql.replaceAll('?', `$${params.length}`)); };
  if (kind === 'product' || kind === 'order') add('kind = ?', kind);
  if (rating >= 1 && rating <= 5) add('rating = ?', rating);
  if (product) add('product_slug = ?', product);
  if (q) add('(order_ref ILIKE ? OR customer_name ILIKE ? OR customer_phone LIKE ? OR product_name ILIKE ? OR title ILIKE ? OR comment ILIKE ?)', likeText(q));
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const [summaryRow, countRow, rows] = await Promise.all([
    db.one(`${ALL_REVIEWS_CTE}
      SELECT count(*)::int AS all, count(*) FILTER (WHERE kind = 'product')::int AS product,
        count(*) FILTER (WHERE kind = 'order')::int AS "order",
        coalesce(round(avg(rating)::numeric, 1), 0)::float AS average
      FROM all_reviews`),
    db.one(`${ALL_REVIEWS_CTE} SELECT count(*)::int AS n FROM all_reviews ${clause}`, params),
    db.query(`${ALL_REVIEWS_CTE}
      SELECT * FROM all_reviews ${clause}
      ORDER BY at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset])
  ]);

  return {
    counts:{ all:summaryRow?.all || 0, product:summaryRow?.product || 0, order:summaryRow?.order || 0 },
    average:Number(summaryRow?.average || 0),
    total:Number(countRow?.n || 0),
    reviews:rows.map(r => ({
      kind:r.kind,
      id:r.id,
      orderRef:r.order_ref,
      customerId:r.customer_id === null ? null : String(r.customer_id),
      customerName:r.customer_name || 'Customer',
      customerPhone:r.customer_phone || '',
      productSlug:r.product_slug || null,
      productName:r.product_name || null,
      rating:Number(r.rating),
      title:r.title || '',
      comment:r.comment || '',
      at:r.at
    }))
  };
}

export { toOrderReview, findOrderReviews, upsertOrderReview, listProductReviews, listAdminReviews };
