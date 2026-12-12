// The payment gateways calling us.
//   POST /api/webhooks/razorpay   payment.captured / order.paid / qr_code.credited, signed with RAZORPAY_WEBHOOK_SECRET
//   POST /api/webhooks/cashfree   PAYMENT_SUCCESS_WEBHOOK (and failed / dropped), signed with the Cashfree client secret
// Mounted before the JSON parser: each signature is checked over the raw body, byte for byte.
import express, { Router } from 'express';

function paymentsWebhookRoutes({ payments }){
  const r = Router();
  const rawBody = express.raw({ type:'*/*', limit:'64kb' });
  for (const gateway of ['razorpay', 'cashfree']){
    r.post(`/webhooks/${gateway}`, rawBody, async (req, res) => {
      const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      await payments.handleWebhook(gateway, raw, req.headers);
      res.json({ ok:true });
    });
  }
  return r;
}

export { paymentsWebhookRoutes };
