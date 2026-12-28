// Orders.
// Checkout (logged in: every order belongs to the customer's account)
//   POST /api/orders                  { items:[{ id, qty }], customer } -> 201 order number, totals and how it is paid: `hosted`
//                                     ({ sessionId, mode }: the checkout window) or the UPI / card tabs' details, and `cod`
//                                     (what cash on delivery would cost: { available, shipping, total, extra } or
//                                     { available:false, reason }; absent when the shop does not offer it). 401 when nobody
//                                     is logged in
//   POST /api/orders/:ref/cod         -> { ref, status:'cod', subtotal, shipping, total }   the customer chose cash on
//                                     delivery: confirmed with the COD delivery charge, no payment (409 paid / expired /
//                                     cod_off / cod_limit / out_of_stock, 400 cod_not_serviceable)
//   POST /api/orders/quote            { items:[{ id, qty }], pincode } -> { subtotal, shipping, total, free, courier, days, etd }
//                                     the delivery charge to that PIN code, shown as soon as it is typed (400 not_serviceable:
//                                     no courier goes there; 503: Shiprocket could not be asked)
//   GET  /api/orders/:ref             -> { ref, status, total, utr, reason, paymentId }
//   POST /api/orders/:ref/check       -> the same, asking the payment gateway right now (the checkout window just closed)
//   POST /api/orders/:ref/other-way   { why? } -> the UPI / card tabs' details (the customer left the checkout window)
//   POST /api/orders/:ref/qr          -> { upi | image, framed, expiresAt }   the order's UPI QR code (computer checkout),
//                                     from whichever payment gateway is working
//   POST /api/orders/:ref/upi-links   { device } -> { links:{ gpay, phonepe, paytm, bhim, any } }   links that open a UPI
//                                     app with the payment filled in (phone checkout)
//   POST /api/orders/:ref/razorpay    { paymentId, signature } -> status (checks the payment with Razorpay)
//   POST /api/orders/:ref/test-card   { number, cvv } -> status "paid"   (the default card only)
// My Orders (logged in)
//   GET  /api/me/orders               -> { orders }   newest first
//   GET  /api/me/orders/:ref          -> { order }    with the delivery address and the tracking timeline
//   POST /api/me/orders/:ref/cancel   { reason? } -> { order }   cancels before the order ships
//   GET  /api/me/notifications        -> { notifications, unreadCount }
//   POST /api/me/notifications/read   -> { notifications, unreadCount }
import { Router } from 'express';
import { rateLimit } from '../../lib/http.js';
import { requireCustomer } from '../auth/auth.middleware.js';

function ordersRoutes({ orders, returns, support }){
  const r = Router();
  const limitOrders = rateLimit(30, 60e3), limitPay = rateLimit(30, 60e3), limitCancel = rateLimit(10, 60e3), limitQuote = rateLimit(40, 60e3);

  r.post('/orders/quote', async (req, res) => {
    limitQuote(req.ip);
    res.json(await orders.deliveryQuote(req.body));
  });

  r.post('/orders', async (req, res) => {
    limitOrders(req.ip);
    res.status(201).json(await orders.placeOrder(req.body, req.customer?.id || null));
  });

  r.get('/orders/:ref', async (req, res) => {
    res.json(await orders.status(req.params.ref));
  });

  // the checkout window closed or finished: ask the payment gateway now -> the same as GET /orders/:ref
  r.post('/orders/:ref/check', async (req, res) => {
    limitPay(req.ip);
    res.json(await orders.checkNow(req.params.ref));
  });

  // the customer chose the page's own UPI and Card tabs instead of the checkout window (or it could not open:
  // { why:'unavailable' }) -> the options for those tabs. 409 'paid' when the payment had just arrived.
  r.post('/orders/:ref/other-way', async (req, res) => {
    limitPay(req.ip);
    res.json(await orders.otherWay(req.params.ref, req.body));
  });

  r.post('/orders/:ref/qr', async (req, res) => {
    limitPay(req.ip);
    res.json(await orders.qr(req.params.ref));
  });

  r.post('/orders/:ref/upi-links', async (req, res) => {
    limitPay(req.ip);
    res.json(await orders.upiLinks(req.params.ref, req.body));
  });

  r.post('/orders/:ref/razorpay', async (req, res) => {
    limitPay(req.ip);
    res.json(await orders.confirmRazorpay(req.params.ref, req.body));
  });

  // the customer left the payment page (Back, closed the checkout, left the site): their unpaid checkout ends now
  r.post('/orders/:ref/leave', requireCustomer, async (req, res) => {
    limitPay(req.ip);
    res.json(await orders.leaveCheckout(req.customer.id, req.params.ref));
  });

  // the customer chose cash on delivery for their checkout
  r.post('/orders/:ref/cod', requireCustomer, async (req, res) => {
    limitPay(req.ip);
    res.json(await orders.chooseCod(req.customer.id, req.params.ref));
  });

  // { number, cvv } of the default card -> status "paid"
  r.post('/orders/:ref/test-card', async (req, res) => {
    limitPay(req.ip);
    res.json(await orders.payTestCard(req.params.ref, req.body));
  });

  r.get('/me/orders', requireCustomer, async (req, res) => {
    res.json({ orders:await orders.myOrders(req.customer.id) });
  });

  r.get('/me/orders/:ref', requireCustomer, async (req, res) => {
    res.json({ order:await orders.myOrder(req.customer.id, req.params.ref) });
  });

  r.post('/me/orders/:ref/cancel', requireCustomer, async (req, res) => {
    limitCancel(req.ip);
    res.json({ order:await orders.cancelMyOrder(req.customer.id, req.params.ref, req.body?.reason) });
  });

  r.get('/me/notifications', requireCustomer, async (req, res) => {
    res.json(await orders.myNotifications(req.customer.id));
  });

  r.post('/me/notifications/read', requireCustomer, async (req, res) => {
    res.json(await orders.readNotifications(req.customer.id));
  });

  r.post('/me/orders/:ref/reviews', requireCustomer, async (req, res) => {
    res.json(await orders.reviewMyOrderItem(req.customer.id, req.params.ref, req.body));
  });

  r.post('/me/orders/:ref/feedback', requireCustomer, async (req, res) => {
    res.json(await orders.reviewWholeOrder(req.customer.id, req.params.ref, req.body));
  });

  r.post('/me/orders/:ref/returns', requireCustomer, async (req, res) => {
    res.status(201).json(await returns.requestReturn(req.customer.id, req.params.ref, req.body));
  });

  r.post('/me/orders/:ref/returns/:reqRef/cancel', requireCustomer, async (req, res) => {
    limitCancel(req.ip);
    res.json(await returns.cancelReturn(req.customer.id, req.params.ref, req.params.reqRef));
  });

  r.post('/me/orders/:ref/support', requireCustomer, async (req, res) => {
    res.status(201).json(await support.requestSupport(req.customer.id, req.params.ref, req.body));
  });

  return r;
}

export { ordersRoutes };
