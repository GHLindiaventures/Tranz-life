// The product catalogue and its stock: what the website sells, the admin panel's Products and Inventory pages, and
// the stock check at checkout. The SQL is in products.repo.js (catalogue, photos) and stock.repo.js (stock history).
//
// Stock, for a tracked product:
//   in stock    units in the warehouse not sold yet (products.stock)
//   held        units in orders whose UTR is being checked (an unpaid checkout holds nothing)
//   available   in stock - held: what customers can still buy. 0 shows "Sold out" on the website.
// When an order is paid its units leave the stock (stock.repo.js takeStockForOrder); when a paid order is cancelled
// they come back. A product whose stock is not counted yet (the six built-in ones at first) never sells out.
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { BUILT_IN_PRODUCTS, SHIPPING } from '../../lib/shared.js';
import { checkProduct, slugFor } from './product-input.js';
import * as repo from './products.repo.js';
import { adminProductView, shopView } from './products.views.js';
<<<<<<< HEAD
=======
import { listAdminReviews, listProductReviews } from './reviews.repo.js';
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
import * as stock from './stock.repo.js';

const ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const STOCK_MODES = { add:'restock', remove:'adjust', count:'count' };
const tidy = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

// the first problem in a { field: message } list, as a 400 the form can show next to that field
function invalid(errors){
  const [field, message] = Object.entries(errors)[0];
  const err = badRequest(message); err.field = field;
  return err;
}

// a photo's real type from its first bytes (whatever the browser said it was), or null
function imageType(b){
  if (b.length > 3 && b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'image/png';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

// copies the website's six products into the products table, once: changes made later on the admin panel are kept.
// Their stock starts uncounted, so the shop keeps selling until someone counts it on the Inventory page.
async function addBuiltInProducts(db){
  for (const [i, p] of BUILT_IN_PRODUCTS.entries()){
    await repo.insertProduct(db, {
      id:p.id, name:p.name, shortName:p.short, category:p.cat, tag:p.tag, price:p.price, size:p.size, description:p.desc,
      ingredients:p.ing, directions:p.dosage || '', barcode:p.barcode || '', builtIn:true, sortOrder:(i + 1) * 10, trackStock:false
    });
  }
}

function createProductService({ db, log = console }){
  async function find(id){
    const p = ID.test(id || '') ? await repo.getProduct(db, id) : null;
    if (!p) throw notFound('That product was not found.');
    return p;
  }

  // ---------- the website ----------
  async function shopCatalogue(){
    const products = await repo.listProducts(db, { activeOnly:true });
    return { products:products.map(p => shopView(p, SHIPPING.maxQty)), maxQty:SHIPPING.maxQty, currency:SHIPPING.currency };
  }

  async function image(id){
    return ID.test(id || '') ? repo.getImage(db, id) : null;
  }

  // ---------- checkout ----------
  // the products a checkout may buy, for priceOrder (conn: the database or a transaction). A hidden product is left
  // out, so priceOrder answers "no longer available".
  async function forPricing(conn, ids){
    return (await repo.getProducts(conn, ids)).filter(p => p.status === 'active');
  }

  // inside the checkout's transaction: keeps other checkouts off these products until the order is saved
  const lockForCheckout = (t, ids) => repo.lockProducts(t, ids);

  // stops the order when a tracked product has fewer units left than it wants
  function checkAvailable(items, catalogue){
    for (const item of items){
      const p = catalogue.find(x => x.id === item.id);
      if (!p?.trackStock || item.qty <= p.available) continue;
      throw conflict('out_of_stock', p.available <= 0
        ? `Sorry, ${p.name} is sold out. Please remove it from your bag.`
        : `Only ${p.available} of ${p.name} left. Please lower the quantity in your bag.`);
    }
  }

  // ---------- the admin panel: Products ----------
  async function adminList(){
    return (await repo.listProducts(db)).map(adminProductView);
  }

  async function adminProduct(id){
    const p = await find(id);
    return { ...adminProductView(p), timesOrdered:await repo.timesOrdered(db, id), movements:await stock.listMovements(db, { productId:id, limit:50 }) };
  }

  // a website id from the name that no product uses yet: sleep-gummies, sleep-gummies-2, …
  async function freeId(name){
    const base = slugFor(name);
    for (let n = 1; n < 100; n++){
      const id = n === 1 ? base : `${base}-${n}`;
      if (ID.test(id) && !await repo.productExists(db, id)) return id;
    }
    throw conflict('id_taken', 'Choose a different name for this product.');
  }

  async function create(input, admin){
    const { product, errors } = checkProduct(input, { creating:true });
    if (errors) throw invalid(errors);
    const id = await freeId(product.name);
    await db.tx(async t => {
      await repo.insertProduct(t, { ...product, id, trackStock:true, stock:0 });
      await stock.setCountedStock(t, id, product.openingStock, { note:'Opening stock', adminId:admin.id, by:admin.name });
    });
    log.info(`[products] ${id} added by ${admin.name}: ${product.name}, ₹${product.price}, ${product.openingStock} in stock`);
    return adminProduct(id);
  }

  async function update(id, input, admin){
    const current = await find(id);
    const { product, errors } = checkProduct(input, { builtIn:current.builtIn });
    if (errors) throw invalid(errors);
    await repo.updateProduct(db, id, product);
    if (product.price !== undefined && product.price !== current.price) log.info(`[products] ${id}: price ₹${current.price} -> ₹${product.price} (${admin.name})`);
    if (product.status && product.status !== current.status) log.info(`[products] ${id} ${product.status === 'hidden' ? 'hidden from' : 'shown on'} the website (${admin.name})`);
    return adminProduct(id);
  }

  // deletes a product that was added by mistake. One that has been ordered stays (hide it instead).
  async function remove(id, admin){
    const p = await find(id);
    if (p.builtIn) throw conflict('built_in', `${p.name} is part of the website's design, so it cannot be deleted. Hide it instead.`);
    if (await repo.timesOrdered(db, id)) throw conflict('ordered', `${p.name} has orders, so it is kept for their history. Hide it instead.`);
    await repo.deleteProduct(db, id);
    log.info(`[products] ${id} deleted by ${admin.name}`);
    return { ok:true };
  }

  async function saveImage(id, bytes){
    const p = await find(id);
    if (p.builtIn) throw conflict('built_in', "The built-in products use the website's own pictures.");
    if (!bytes?.length) throw badRequest('Choose a photo.');
    if (bytes.length > MAX_IMAGE_BYTES) throw badRequest('That photo is too big. The most is 2 MB.');
    const type = imageType(bytes);
    if (!type) throw badRequest('Use a JPG, PNG or WebP photo.');
    await repo.saveImage(db, id, type, bytes);
    return adminProduct(id);
  }

  async function removeImage(id){
    await find(id);
    await repo.deleteImage(db, id);
    return adminProduct(id);
  }

  // ---------- the admin panel: Inventory ----------
  // mode: add (a delivery came in), remove (damaged, expired, samples) or count (the stock was counted: set it)
  async function changeStock(id, { mode, qty, note }, admin){
    const p = await find(id);
    const n = Number(qty);
    if (!STOCK_MODES[mode]) throw badRequest('Choose add, remove or count.');
    if (!Number.isInteger(n) || n < 0 || n > 1000000 || (mode !== 'count' && n === 0)) throw badRequest('Enter a number of units.');
    if (mode !== 'count' && !p.trackStock) throw conflict('untracked', `Count the stock of ${p.name} first.`);
    if (mode === 'remove' && n > p.stock) throw badRequest(`There are only ${p.stock} of ${p.name} in stock.`);
    const why = tidy(note, 200);
    await db.tx(async t => {
      if (mode === 'count') await stock.setCountedStock(t, id, n, { note:why, adminId:admin.id, by:admin.name });
      else await stock.moveStock(t, { productId:id, change:mode === 'add' ? n : -n, reason:STOCK_MODES[mode], note:why, adminId:admin.id, by:admin.name });
    });
    log.info(`[stock] ${id}: ${mode} ${n}${why ? ` (${why})` : ''} by ${admin.name}`);
    return adminProduct(id);
  }

  // stops counting a product's stock: it never sells out again until it is counted
  async function stopTracking(id, admin){
    await find(id);
    await repo.setTracking(db, id, false);
    log.info(`[stock] ${id}: stock no longer tracked (${admin.name})`);
    return adminProduct(id);
  }

  async function movements(productId){
    if (productId && !ID.test(productId)) return [];
    return stock.listMovements(db, { productId:productId || null, limit:200 });
  }

  async function adminReviews(query = {}){
    const kind = query.kind === 'product' || query.kind === 'order' ? query.kind : 'all';
    const rating = Math.max(0, Math.min(5, Number.parseInt(query.rating, 10) || 0));
    const product = ID.test(String(query.product || '')) ? String(query.product) : '';
    const q = tidy(query.q, 80);
    const page = Math.max(1, Math.min(10000, Number.parseInt(query.page, 10) || 1));
    const limit = 30;
    const data = await listAdminReviews(db, { kind, rating, product, q, limit, offset:(page - 1) * limit });
    return { ...data, page, pages:Math.max(1, Math.ceil(data.total / limit)) };
  }

  return {
<<<<<<< HEAD
    shopCatalogue, image, forPricing, lockForCheckout, checkAvailable,
    adminList, adminProduct, create, update, remove, saveImage, removeImage, changeStock, stopTracking, movements
=======
    shopCatalogue, image, productReviews, forPricing, lockForCheckout, checkAvailable,
    adminList, adminProduct, create, update, remove, saveImage, removeImage, changeStock, stopTracking, movements, adminReviews
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
  };
}

export { createProductService, addBuiltInProducts };
