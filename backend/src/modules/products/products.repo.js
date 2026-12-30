// SQL for the product catalogue and product photos. Reading returns whole products with how many units unpaid orders
// hold right now, so "available" is always worked out the same way.
// In PostgreSQL: products.id is the numeric primary key (1, 2, 3...) and products.slug is the short shop code ('gummies', ...).

// A checkout that is not paid yet holds no stock (as on Flipkart): going to the payment page and back, however many
// times, never makes a product look sold out. Units leave the stock only when the payment succeeds (stock.repo.js
// takeStockForOrder); if the last unit went to someone else first, that payment is refused or refunded.
// Only an order whose UTR the admin is checking holds its units (the customer says they already paid).
// HOLD_MINUTES: how long an unpaid checkout stays open before it ends (orders.service.js expireUnpaid).
const HOLD_MINUTES = 30;
const HELD = `
  SELECT oi.product_id, sum(oi.qty)::int AS held
  FROM order_items oi JOIN orders o ON o.id = oi.order_id
  WHERE o.status = 'verifying'
  GROUP BY oi.product_id`;
const SELECT = `
  SELECT p.*, coalesce(h.held, 0) AS held, i.updated_at AS image_at
  FROM products p
  LEFT JOIN (${HELD}) h ON h.product_id = p.id
  LEFT JOIN product_images i ON i.product_id = p.id`;
const ORDER = 'ORDER BY p.sort_order, p.created_at, p.id';

// available: units a customer can still buy (null when the stock is not tracked, so it never runs out)
function toProduct(r){
  if (!r) return null;
  return {
    id:r.slug, dbId:String(r.id), name:r.name, shortName:r.short_name, category:r.category, tag:r.tag, price:r.price, size:r.size,
    weightG:r.weight_g ?? 250,
    description:r.description, ingredients:r.ingredients || [], directions:r.directions, barcode:r.barcode,
    status:r.status, builtIn:r.built_in, sortOrder:r.sort_order,
    trackStock:r.track_stock, stock:r.stock, held:Number(r.held), lowStockAt:r.low_stock_at,
    available:r.track_stock ? r.stock - Number(r.held) : null,
    imageVersion:r.image_at ? new Date(r.image_at).getTime() : null,
    createdAt:r.created_at, updatedAt:r.updated_at
  };
}

// the form's names -> the table's columns (what updateProduct may change)
const COLUMNS = {
  name:'name', shortName:'short_name', category:'category', tag:'tag', price:'price', size:'size', description:'description',
  ingredients:'ingredients', directions:'directions', barcode:'barcode', status:'status', sortOrder:'sort_order', lowStockAt:'low_stock_at',
  weightG:'weight_g'
};

// ---------- reading ----------
async function listProducts(db, { activeOnly = false } = {}){
  return (await db.query(`${SELECT} ${activeOnly ? "WHERE p.status = 'active'" : ''} ${ORDER}`)).map(toProduct);
}

async function getProduct(db, slug){
  return toProduct(await db.one(`${SELECT} WHERE p.slug = $1`, [slug]));
}

async function getProducts(db, slugs){
  return (await db.query(`${SELECT} WHERE p.slug = ANY($1) ${ORDER}`, [slugs])).map(toProduct);
}

// locks these products' rows until the transaction ends, so two checkouts cannot both take the last unit
async function lockProducts(db, slugs){
  await db.query('SELECT id FROM products WHERE slug = ANY($1) ORDER BY id FOR UPDATE', [slugs]);
}

async function productExists(db, slug){
  return !!await db.one('SELECT 1 FROM products WHERE slug = $1', [slug]);
}

async function timesOrdered(db, slug){
  return Number((await db.one('SELECT count(*) AS n FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE p.slug = $1', [slug])).n);
}

// ---------- writing ----------
async function insertProduct(db, p){
  await db.query(
    `INSERT INTO products (slug, name, short_name, category, tag, price, size, description, ingredients, directions, barcode,
       status, built_in, sort_order, track_stock, stock, low_stock_at, weight_g)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
     ON CONFLICT (slug) DO NOTHING`,
    [p.id, p.name, p.shortName ?? '', p.category, p.tag ?? '', p.price, p.size ?? '', p.description ?? '',
      JSON.stringify(p.ingredients ?? []), p.directions ?? '', p.barcode ?? '', p.status ?? 'active', !!p.builtIn,
      p.sortOrder ?? 100, p.trackStock ?? true, p.stock ?? 0, p.lowStockAt ?? 20, p.weightG ?? 250]);
}

// changes only the fields given (names as in COLUMNS)
async function updateProduct(db, slug, fields){
  const keys = Object.keys(fields).filter(k => COLUMNS[k]);
  if (!keys.length) return;
  const sets = keys.map((k, i) => `${COLUMNS[k]} = $${i + 2}`);
  const values = keys.map(k => k === 'ingredients' ? JSON.stringify(fields[k]) : fields[k]);
  await db.query(`UPDATE products SET ${sets.join(', ')}, updated_at = now() WHERE slug = $1`, [slug, ...values]);
}

async function setTracking(db, slug, on){
  await db.query('UPDATE products SET track_stock = $2, updated_at = now() WHERE slug = $1', [slug, on]);
}

async function deleteProduct(db, slug){
  await db.query('DELETE FROM products WHERE slug = $1', [slug]);
}

// ---------- photos ----------
async function saveImage(db, slug, contentType, bytes){
  await db.query(
    `INSERT INTO product_images (product_id, content_type, data)
     SELECT id, $2, $3 FROM products WHERE slug = $1
     ON CONFLICT (product_id) DO UPDATE SET content_type = EXCLUDED.content_type, data = EXCLUDED.data, updated_at = now()`,
    [slug, contentType, bytes]);
}

// { contentType, data (Buffer), updatedAt } or null
async function getImage(db, slug){
  const row = await db.one(
    'SELECT i.content_type, i.data, i.updated_at FROM product_images i JOIN products p ON p.id = i.product_id WHERE p.slug = $1',
    [slug]);
  return row && { contentType:row.content_type, data:Buffer.from(row.data), updatedAt:row.updated_at };
}

async function deleteImage(db, slug){
  await db.query('DELETE FROM product_images i USING products p WHERE i.product_id = p.id AND p.slug = $1', [slug]);
}

export {
  HOLD_MINUTES, listProducts, getProduct, getProducts, lockProducts, productExists, timesOrdered,
  insertProduct, updateProduct, setTracking, deleteProduct, saveImage, getImage, deleteImage
};
