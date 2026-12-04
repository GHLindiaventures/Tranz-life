// SQL for stock changes. Every change to products.stock goes through moveStock, which also writes the history row
// (stock_movements) linked cleanly to product_id, order_id (if any) and admin_id (if manual).

import { conflict } from '../../lib/errors.js';

// changes a product's stock by `change` and records why. Returns the new stock. Stock never goes below 0: a change
// that would take it there is refused (409 out_of_stock) and nothing is written.
async function moveStock(db, { productId: slug, change, reason, note = '', orderRef = null, adminId = null, by = '' }){
  const row = await db.one(
    'UPDATE products SET stock = stock + $2, updated_at = now() WHERE slug = $1 AND ($2 >= 0 OR stock + $2 >= 0) RETURNING id, stock',
    [slug, change]);
  if (!row){
    const p = await db.one('SELECT name, stock FROM products WHERE slug = $1', [slug]);
    throw conflict('out_of_stock', p ? `There are only ${Math.max(0, p.stock)} of ${p.name} in stock.` : 'That product was not found.');
  }
  await db.query(
    `INSERT INTO stock_movements (product_id, order_id, admin_id, change, stock_after, reason, note, by_name)
     VALUES ($1, (SELECT id FROM orders WHERE order_ref = $2), $3, $4, $5, $6, $7, $8)`,
    [row.id, orderRef, adminId, change, row.stock, reason, note, by]);
  return row.stock;
}

// the stock was counted: it becomes `count`, and from now on it is tracked. Returns the new stock.
async function setCountedStock(db, slug, count, { note = '', adminId = null, by = '' } = {}){
  const { stock } = await db.one('SELECT stock FROM products WHERE slug = $1 FOR UPDATE', [slug]);
  await db.query('UPDATE products SET track_stock = true WHERE slug = $1', [slug]);
  return moveStock(db, { productId:slug, change:count - stock, reason:'count', note, adminId, by });
}

// an order was paid: its units leave the stock (once; tracked products only). The products are locked and checked
// first: when any is short, nothing is taken and it returns { ok:false, short:[{ name, wanted, left }] }.
// Otherwise { ok:true }.
async function takeStockForOrder(db, ref){
  const order = await db.one('SELECT id FROM orders WHERE order_ref = $1 AND NOT stock_taken FOR UPDATE', [ref]);
  if (!order) return { ok:true }; // already taken
  const items = await db.query(
    `SELECT p.slug AS product_slug, p.name, p.stock, oi.qty FROM order_items oi JOIN products p ON p.id = oi.product_id
     WHERE oi.order_id = $1 AND p.track_stock ORDER BY p.id FOR UPDATE OF p`, [order.id]);
  const short = items.filter(i => i.stock < i.qty).map(i => ({ name:i.name, wanted:i.qty, left:Math.max(0, i.stock) }));
  if (short.length) return { ok:false, short };
  await db.query('UPDATE orders SET stock_taken = true WHERE id = $1', [order.id]);
  for (const i of items) await moveStock(db, { productId:i.product_slug, change:-i.qty, reason:'sale', orderRef:ref, by:'Shop' });
  return { ok:true };
}

// what a short result means for the customer: "Liver Booster (2 wanted, 1 left)"
const shortText = short => short.map(s => `${s.name} (${s.wanted} wanted, ${s.left} left)`).join(', ');

// a paid order was cancelled: the units it took come back (worked out from its own history, so it happens once)
async function returnStockForOrder(db, ref, admin){
  const byName = typeof admin === 'string' ? admin : (admin?.name || '');
  const adminId = typeof admin === 'object' ? (admin?.id || null) : null;
  const taken = await db.query(
    `SELECT p.slug AS product_slug, sum(m.change)::int AS net
     FROM stock_movements m
     JOIN products p ON p.id = m.product_id
     JOIN orders o ON o.id = m.order_id
     WHERE o.order_ref = $1 AND m.reason IN ('sale', 'cancel')
     GROUP BY p.slug HAVING sum(m.change) < 0 ORDER BY p.slug`, [ref]);
  for (const t of taken) await moveStock(db, { productId:t.product_slug, change:-t.net, reason:'cancel', orderRef:ref, adminId, by:byName });
}

<<<<<<< HEAD
=======
async function moveReturnItems(db, orderRef, items, { direction, reason, note = '', by = '' }){
  const byName = typeof by === 'string' ? by : (by?.name || '');
  const adminId = typeof by === 'object' ? (by?.id || null) : null;
  const slugs = [...new Set((items || []).map(i => i.productId || i.id).filter(Boolean))];
  if (!slugs.length) return;
  const tracked = new Set((await db.query('SELECT slug FROM products WHERE slug = ANY($1) AND track_stock ORDER BY id FOR UPDATE', [slugs])).map(r => r.slug));
  for (const item of items){
    const slug = item.productId || item.id, qty = Number(item.qty || 0);
    if (!tracked.has(slug) || qty <= 0) continue;
    await moveStock(db, { productId:slug, change:direction * qty, reason, note, orderRef, adminId, by:byName });
  }
}

const restoreReturnStock = (db, orderRef, items, by, note = '') =>
  moveReturnItems(db, orderRef, items, { direction:1, reason:'return', note, by });

const takeReplacementStock = (db, orderRef, items, by, note = '') =>
  moveReturnItems(db, orderRef, items, { direction:-1, reason:'replacement', note, by });

>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
// the newest changes first, for one product or all of them
async function listMovements(db, { productId: slug = null, limit = 100 } = {}){
  const rows = await db.query(
    `SELECT m.*, p.slug AS product_slug, p.name AS product_name, o.order_ref
     FROM stock_movements m
     JOIN products p ON p.id = m.product_id
     LEFT JOIN orders o ON o.id = m.order_id
     WHERE ($1::text IS NULL OR p.slug = $1) ORDER BY m.id DESC LIMIT $2`, [slug, limit]);
  return rows.map(r => ({
    id:Number(r.id), productId:r.product_slug, productName:r.product_name, change:r.change, stockAfter:r.stock_after,
    reason:r.reason, note:r.note, orderRef:r.order_ref, by:r.by_name, at:r.created_at
  }));
}

<<<<<<< HEAD
export { moveStock, setCountedStock, takeStockForOrder, returnStockForOrder, listMovements };
=======
export { moveStock, setCountedStock, takeStockForOrder, shortText, returnStockForOrder, restoreReturnStock, takeReplacementStock, listMovements };
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
