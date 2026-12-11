// The admin panel's Products and Inventory pages (mounted by admin.routes.js behind the sign-in). Adding and changing
// products, prices and photos needs an owner; staff can count and change stock.
//   GET  /api/admin/products                      -> { products }   every product, hidden ones too, with its stock
//   POST /api/admin/products                      { name, category, price, size, … openingStock } -> product      (owner)
//   GET  /api/admin/products/:id                  -> product with its recent stock history
//   POST /api/admin/products/:id                  { the fields to change } -> product                            (owner)
//   POST /api/admin/products/:id/delete           only a product that was never ordered                          (owner)
//   POST /api/admin/products/:id/image            the photo itself: JPG, PNG or WebP up to 2 MB (productImageRoutes, owner)
//   POST /api/admin/products/:id/image/delete                                                                    (owner)
//   POST /api/admin/products/:id/stock            { mode: add | remove | count, qty, note } -> product
//   POST /api/admin/products/:id/untrack          stop counting its stock (it never sells out)                   (owner)
//   GET  /api/admin/stock?product=id              -> { movements }  the stock history, newest first
import express, { Router } from 'express';
import { recordActivity } from '../activity/activity.middleware.js';
import { requireAdmin, requireOwner } from '../auth/auth.middleware.js';

function productsAdminRoutes({ products }){
  const r = Router();

  r.get('/products', async (req, res) => res.json({ products:await products.adminList() }));
  r.post('/products', requireOwner, async (req, res) => res.status(201).json(await products.create(req.body, req.admin)));
  r.get('/products/:id', async (req, res) => res.json(await products.adminProduct(req.params.id)));
  r.post('/products/:id', requireOwner, async (req, res) => res.json(await products.update(req.params.id, req.body, req.admin)));
  r.post('/products/:id/delete', requireOwner, async (req, res) => res.json(await products.remove(req.params.id, req.admin)));
  r.post('/products/:id/image/delete', requireOwner, async (req, res) => res.json(await products.removeImage(req.params.id)));
  r.post('/products/:id/stock', async (req, res) => res.json(await products.changeStock(req.params.id, req.body, req.admin)));
  r.post('/products/:id/untrack', requireOwner, async (req, res) => res.json(await products.stopTracking(req.params.id, req.admin)));
  r.get('/stock', async (req, res) => res.json({ movements:await products.movements(String(req.query.product || '')) }));
  r.get('/reviews', async (req, res) => res.json(await products.adminReviews(req.query)));

  return r;
}

// The photo upload sends the image itself, not JSON, so app.js mounts this before the JSON-only rule. The Bearer
// token it needs cannot be sent by another site, so it is safe from forged requests too.
function productImageRoutes({ db, products }){
  const r = Router();
  const photo = express.raw({ type:() => true, limit:'2mb' });
  r.post('/admin/products/:id/image', requireAdmin(db), requireOwner, recordActivity(db, { base:'/admin' }), photo, async (req, res) => {
    res.json(await products.saveImage(req.params.id, Buffer.isBuffer(req.body) ? req.body : null));
  });
  return r;
}

export { productsAdminRoutes, productImageRoutes };
