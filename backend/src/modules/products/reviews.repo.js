// SQL for verified product reviews (one per customer per product, linked to a delivered order item).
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

export { toOrderReview, findOrderReviews, upsertOrderReview, listProductReviews };
