// The admin panel's Orders pages (mounted by admin.routes.js behind the sign-in; req.admin is the staff member).
//   GET  /api/admin/orders?status=&q=&from=&to=&page=   -> { orders, counts, page, pages, total }
//        status: all | awaiting_payment | verifying | paid | to_pack | to_ship | shipped | delivered | rejected |
//                cancelled | refund_due; q: order number, name, phone or email; from / to: 2026-11-30 (days in India)
//   GET  /api/admin/orders/pulse?since=ISO              -> { now, orders, counts }   orders placed since (the new-order alert)
//   GET  /api/admin/orders/export?(same filters)        a CSV file                    (owner)
//   GET  /api/admin/orders/:ref                         -> the order in full, with its history
//   POST /api/admin/orders/:ref/confirm   { utr? }      the payment was found (utr: when the customer never sent one)
//   POST /api/admin/orders/:ref/reject    { reason }    the UTR was not found (the customer sees the reason)
//   POST /api/admin/orders/:ref/delivery  { step }      packed | shipped | out_for_delivery | delivered
//   POST /api/admin/orders/:ref/ship      { courier, trackingNo }
//   POST /api/admin/orders/:ref/cancel    { reason }    before it ships (the customer sees the reason)
//   POST /api/admin/orders/:ref/refund    { note }      a cancelled, paid order was refunded   (owner)
//   POST /api/admin/orders/:ref/notes     { text }      a note for the team
import { Router } from 'express';
import { sendCsv } from '../../lib/csv.js';
import { requireOwner } from '../auth/auth.middleware.js';

function ordersAdminRoutes({ orderAdmin }){
  const r = Router();

  r.get('/orders', async (req, res) => res.json(await orderAdmin.list(req.query)));
  r.get('/orders/pulse', async (req, res) => res.json(await orderAdmin.pulse(req.query.since)));
  r.get('/orders/export', requireOwner, async (req, res) => sendCsv(res, 'orders', await orderAdmin.exportCsv(req.query)));
  r.get('/orders/:ref', async (req, res) => res.json(await orderAdmin.detail(req.params.ref)));

  r.post('/orders/:ref/confirm', async (req, res) => res.json(await orderAdmin.confirmPayment(req.params.ref, req.body.utr, req.admin)));
  r.post('/orders/:ref/reject', async (req, res) => res.json(await orderAdmin.rejectPayment(req.params.ref, req.body.reason, req.admin)));
  r.post('/orders/:ref/delivery', async (req, res) => res.json(await orderAdmin.moveDelivery(req.params.ref, String(req.body.step ?? ''), req.admin)));
  r.post('/orders/:ref/ship', async (req, res) => res.json(await orderAdmin.ship(req.params.ref, req.body, req.admin)));
  r.post('/orders/:ref/cancel', async (req, res) => res.json(await orderAdmin.cancel(req.params.ref, req.body.reason, req.admin)));
  r.post('/orders/:ref/refund', requireOwner, async (req, res) => res.json(await orderAdmin.recordRefund(req.params.ref, req.body.note, req.admin)));
  r.post('/orders/:ref/notes', async (req, res) => res.json(await orderAdmin.addNote(req.params.ref, req.body.text, req.admin)));

  return r;
}

export { ordersAdminRoutes };
