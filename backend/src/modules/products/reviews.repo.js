// SQL for verified product reviews (one per customer per product, linked to a delivered order item).
const toOrderReview = r => ({
  productId:r.product_id, rating:r.rating, title:r.title, comment:r.comment,
  createdAt:r.created_at, updatedAt:r.updated_at
});

const authorLabel = name => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'TranzLife Customer';
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.` : parts[0];
};

async function findOrderReviews(db, rows){
  const customerIds = [...new Set(rows.map(r => r.customer_id).filter(Boolean))];
  if (!customerIds.length) return [];
  return db.query(
    'SELECT customer_id, order_ref, product_id, rating, title, comment, created_at, updated_at FROM product_reviews WHERE customer_id = ANY($1) ORDER BY created_at',
    [customerIds]);
}

async function upsertOrderReview(db, { orderRef, productId, customerId, rating, title, comment }){
  const row = await db.one(
    `INSERT INTO product_reviews (order_ref, product_id, customer_id, rating, title, comment)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (customer_id, product_id)
     DO UPDATE SET order_ref = EXCLUDED.order_ref, rating = EXCLUDED.rating, title = EXCLUDED.title, comment = EXCLUDED.comment, updated_at = now()
     RETURNING order_ref, product_id, rating, title, comment, created_at, updated_at`,
    [orderRef, productId, customerId, rating, title, comment]);
  return toOrderReview(row);
}

async function listProductReviews(db, productId, limit = 50){
  const [summaryRow, rows] = await Promise.all([
    db.one('SELECT count(*)::int AS count, coalesce(round(avg(rating)::numeric, 1), 0)::float AS average FROM product_reviews WHERE product_id = $1', [productId]),
    db.query(
      `SELECT r.id, r.rating, r.title, r.comment, r.created_at, r.updated_at,
         coalesce(nullif(c.name, ''), o.ship_name) AS customer_name
       FROM product_reviews r
       JOIN customers c ON c.id = r.customer_id
       JOIN orders o ON o.ref = r.order_ref
       WHERE r.product_id = $1
       ORDER BY r.updated_at DESC
       LIMIT $2`,
      [productId, limit])
  ]);
  return {
    summary:{ count:Number(summaryRow?.count || 0), average:Number(summaryRow?.average || 0) },
    reviews:rows.map(r => ({
      id:r.id, rating:r.rating, title:r.title, comment:r.comment,
      authorName:authorLabel(r.customer_name), verifiedPurchase:true,
      createdAt:r.created_at, updatedAt:r.updated_at
    }))
  };
}

export { toOrderReview, findOrderReviews, upsertOrderReview, listProductReviews };
