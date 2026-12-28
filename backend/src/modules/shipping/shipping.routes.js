// Shipping through Shiprocket (shipping.service.js).
//   POST /api/webhooks/courier                 Shiprocket's status updates (x-api-key: SHIPROCKET_WEBHOOK_TOKEN). The path
//                                              avoids the word "shiprocket": Shiprocket refuses webhook URLs that contain it.
//   GET  /api/admin/shipping?tab=&q=&page=     the Shipments page -> { setup, tab, counts, orders, page, pages, total }
//                                              tab: ready_to_ship | booking_failed | shipped | delivery_failed | delivered
//   GET  /api/admin/shipping/check             asks Shiprocket now -> { enabled, login, pickup, wallet, checkedAt }
//   POST /api/admin/shipping/boxes             { name, length, breadth, height, maxUnits } adds a box -> { boxes }   (owner)
//   POST /api/admin/shipping/boxes/:id         the same, changes one -> { boxes }                                (owner)
//   POST /api/admin/shipping/boxes/:id/delete  removes one (never the last) -> { boxes }                          (owner)
//   POST /api/admin/orders/:ref/book-courier   book the courier now (also again after a failed delivery)
//   GET  /api/admin/orders/:ref/label          -> { url } the label PDF to print
import express, { Router } from 'express';
import { requireOwner } from '../auth/auth.middleware.js';

function shippingWebhookRoutes({ shipping }){
  const r = Router();
  r.post('/webhooks/courier', express.json({ limit:'64kb' }), async (req, res) => {
    res.json(await shipping.handleWebhook(req.body || {}, req.headers));
  });
  return r;
}

function shippingAdminRoutes({ shipping }){
  const r = Router();
  r.get('/shipping', async (req, res) => res.json(await shipping.overview(req.query)));
  r.get('/shipping/check', async (req, res) => res.json(await shipping.check()));
  r.post('/shipping/boxes', requireOwner, async (req, res) => res.json({ boxes:await shipping.rates.saveBox(null, req.body) }));
  r.post('/shipping/boxes/:id', requireOwner, async (req, res) => res.json({ boxes:await shipping.rates.saveBox(req.params.id, req.body) }));
  r.post('/shipping/boxes/:id/delete', requireOwner, async (req, res) => res.json({ boxes:await shipping.rates.removeBox(req.params.id) }));
  r.post('/orders/:ref/book-courier', async (req, res) => res.json(await shipping.book(req.params.ref, req.admin)));
  r.get('/orders/:ref/label', async (req, res) => res.json(await shipping.label(req.params.ref)));
  return r;
}

export { shippingWebhookRoutes, shippingAdminRoutes };
