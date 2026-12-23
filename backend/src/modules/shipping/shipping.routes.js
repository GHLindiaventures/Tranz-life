// Shipping through Shiprocket (shipping.service.js).
//   POST /api/webhooks/courier                 Shiprocket's status updates (x-api-key: SHIPROCKET_WEBHOOK_TOKEN). The path
//                                              avoids the word "shiprocket": Shiprocket refuses webhook URLs that contain it.
//   POST /api/admin/orders/:ref/book-courier   book the courier now (also again after a failed delivery)
//   GET  /api/admin/orders/:ref/label          -> { url } the label PDF to print
import express, { Router } from 'express';

function shippingWebhookRoutes({ shipping }){
  const r = Router();
  r.post('/webhooks/courier', express.json({ limit:'64kb' }), async (req, res) => {
    res.json(await shipping.handleWebhook(req.body || {}, req.headers));
  });
  return r;
}

function shippingAdminRoutes({ shipping }){
  const r = Router();
  r.post('/orders/:ref/book-courier', async (req, res) => res.json(await shipping.book(req.params.ref, req.admin)));
  r.get('/orders/:ref/label', async (req, res) => res.json(await shipping.label(req.params.ref)));
  return r;
}

export { shippingWebhookRoutes, shippingAdminRoutes };
