// The admin panel's Payments page (mounted by admin.routes.js behind the sign-in).
//   GET /api/admin/payments?kind=all|upi|card|cod|refunded&page= -> { payments, counts, page, pages, total, codDue, last30, refundsDue, refunds, online }
import { Router } from 'express';

function paymentsAdminRoutes({ paymentAdmin }){
  const r = Router();
  r.get('/payments', async (req, res) => res.json(await paymentAdmin.list(req.query)));
  return r;
}

export { paymentsAdminRoutes };
