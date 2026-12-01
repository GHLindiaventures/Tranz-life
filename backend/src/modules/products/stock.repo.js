// SQL for stock changes. Every change to products.stock goes through moveStock, which also writes the history row
// (stock_movements), so the history always adds up to the stock.

// changes a product's stock by `change` and records why. Returns the new stock.
async function moveStock(db, { productId, change, reason, note = '', orderRef = null, by = '' }){
  const row = await db.one('UPDATE products SET stock = stock + $2, updated_at = now() WHERE id = $1 RETURNING stock', [productId, change]);
  await db.query(
    `INSERT INTO stock_movements (product_id, change, stock_after, reason, note, order_ref, by_name)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`, [productId, change, row.stock, reason, note, orderRef, by]);
  return row.stock;
}

// the stock was counted: it becomes `count`, and from now on it is tracked. Returns the new stock.
async function setCountedStock(db, productId, count, { note = '', by = '' } = {}){
  const { stock } = await db.one('SELECT stock FROM products WHERE id = $1 FOR UPDATE', [productId]);
  await db.query('UPDATE products SET track_stock = true WHERE id = $1', [productId]);
  return moveStock(db, { productId, change:count - stock, reason:'count', note, by });
}

// an order was paid: its units leave the stock (once; tracked products only)
async function takeStockForOrder(db, ref){
  const first = await db.one('UPDATE orders SET stock_taken = true WHERE ref = $1 AND NOT stock_taken RETURNING ref', [ref]);
  if (!first) return;
  const items = await db.query(
    `SELECT oi.product_id, oi.qty FROM order_items oi JOIN products p ON p.id = oi.product_id
     WHERE oi.order_ref = $1 AND p.track_stock ORDER BY oi.product_id FOR UPDATE OF p`, [ref]);
  for (const i of items) await moveStock(db, { productId:i.product_id, change:-i.qty, reason:'sale', orderRef:ref, by:'Shop' });
}

// a paid order was cancelled: the units it took come back (worked out from its own history, so it happens once)
async function returnStockForOrder(db, ref, by){
  const taken = await db.query(
    `SELECT product_id, sum(change)::int AS net FROM stock_movements
     WHERE order_ref = $1 AND reason IN ('sale', 'cancel') GROUP BY product_id HAVING sum(change) < 0 ORDER BY product_id`, [ref]);
  for (const t of taken) await moveStock(db, { productId:t.product_id, change:-t.net, reason:'cancel', orderRef:ref, by });
}

async function moveReturnItems(db, orderRef, items, { direction, reason, note = '', by = '' }){
  const ids = [...new Set((items || []).map(i => i.productId || i.id).filter(Boolean))];
  if (!ids.length) return;
  const tracked = new Set((await db.query('SELECT id FROM products WHERE id = ANY($1) AND track_stock ORDER BY id FOR UPDATE', [ids])).map(r => r.id));
  for (const item of items){
    const id = item.productId || item.id, qty = Number(item.qty || 0);
    if (!tracked.has(id) || qty <= 0) continue;
    await moveStock(db, { productId:id, change:direction * qty, reason, note, orderRef, by });
  }
}

const restoreReturnStock = (db, orderRef, items, by, note = '') =>
  moveReturnItems(db, orderRef, items, { direction:1, reason:'return', note, by });

const takeReplacementStock = (db, orderRef, items, by, note = '') =>
  moveReturnItems(db, orderRef, items, { direction:-1, reason:'replacement', note, by });

// the newest changes first, for one product or all of them
async function listMovements(db, { productId = null, limit = 100 } = {}){
  const rows = await db.query(
    `SELECT m.*, p.name AS product_name FROM stock_movements m JOIN products p ON p.id = m.product_id
     WHERE ($1::text IS NULL OR m.product_id = $1) ORDER BY m.id DESC LIMIT $2`, [productId, limit]);
  return rows.map(r => ({
    id:Number(r.id), productId:r.product_id, productName:r.product_name, change:r.change, stockAfter:r.stock_after,
    reason:r.reason, note:r.note, orderRef:r.order_ref, by:r.by_name, at:r.created_at
  }));
}

export { moveStock, setCountedStock, takeStockForOrder, returnStockForOrder, restoreReturnStock, takeReplacementStock, listMovements };
