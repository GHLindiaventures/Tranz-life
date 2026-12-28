// What the admin panel's frame needs on every page:
//   search(q)  the search box (Ctrl+K): orders, customers and products matching some words
//   alerts()   the bell and the dashboard's "Needs your attention": work waiting, stock running out, new enquiries,
//              licences running out
//   system()   the System health page: the database, the settings that switch features on, and the server
import { searchCustomers } from '../customers/customers.repo.js';
import { countOrdersByView, searchOrders } from '../orders/orders.repo.js';

const NEEDS_STOCK = ['low', 'out', 'oversold'];
const COUNTED = ['orders', 'customers', 'products', 'admins', 'enquiries', 'certificates', 'return_requests', 'order_support', 'activity_log'];
const started = Date.now();
const words = q => String(q ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);

// ₹1,234 (whole rupees, Indian grouping)
const rupees = n => `₹${Number(n || 0).toLocaleString('en-IN')}`;

function createWorkspaceService({ db, products, enquiries, certificates, returns, support, config, payments = null, loginMode, mailer = null, chat = null, adminLoginCodes = null }){
  async function search(q){
    const text = words(q);
    if (text.length < 2) return { orders:[], customers:[], products:[] };
    const lower = text.toLowerCase();
    const [orders, customers, catalogue] = await Promise.all([
      searchOrders(db, { view:'all', q:text }, { limit:5, offset:0 }),
      searchCustomers(db, { q:text }, { limit:5, offset:0 }),
      products.adminList()
    ]);
    return {
      orders:orders.orders.map(o => ({ ref:o.ref, name:o.customer.name, total:o.total, status:o.status, deliveryStep:o.deliveryStep })),
      customers:customers.customers.map(c => ({ id:c.id, name:c.name, phone:c.phone, email:c.email || c.loginEmail || '' })),
      products:catalogue.filter(p => `${p.name} ${p.id}`.toLowerCase().includes(lower)).slice(0, 5)
        .map(p => ({ id:p.id, name:p.name, size:p.size, available:p.available, trackStock:p.trackStock, status:p.status }))
    };
  }

  async function alerts(){
    const [orders, cancelRefundRow, catalogue, inbox, licences, retCounts, supCounts] = await Promise.all([
      countOrdersByView(db),
      db.one("SELECT count(*) AS n FROM orders WHERE status = 'cancelled' AND paid_at IS NOT NULL AND refunded_at IS NULL"),
      products.adminList(), enquiries.counts(), certificates.expiring(),
      returns ? returns.counts() : Promise.resolve({ requested:0, refund_due:0, refund_due_amount:0, incoming:0, incoming_amount:0 }),
      support ? support.counts() : Promise.resolve({ open:0 })]);
    const lowStock = catalogue.filter(p => p.status === 'active' && NEEDS_STOCK.includes(p.stockStatus));
    const items = [
      ['pack', orders.to_pack, 'Orders to pack', 'Paid, not packed yet', '#/orders?status=to_pack', 'wait'],
      ['ship', orders.to_ship, 'Ready to ship', 'Packed, waiting for the courier', '#/orders?status=to_ship', 'info'],
      ['delivery_failed', orders.delivery_failed, 'Failed deliveries', 'Returned to us: contact the customer to re-ship or refund', '#/orders?status=delivery_failed', 'bad'],
      ['refund', Number(cancelRefundRow.n), 'Refunds due', 'Cancelled after payment', '#/orders?status=refund_due', 'bad'],
      ['returns', retCounts.requested || 0, 'Return / replacement requests', 'Waiting for review', '#/returns?status=requested', 'wait'],
      ['return_refund', retCounts.refund_due || 0, 'Return refunds due', `Product received: refund ${rupees(retCounts.refund_due_amount)} now`, '#/returns?status=refund_due', 'bad'],
      ['return_incoming', retCounts.incoming || 0, 'Returns on the way', `${rupees(retCounts.incoming_amount)} to refund once the product arrives`, '#/returns?status=approved&type=return', 'info'],
      ['support', supCounts.open || 0, 'Order support tickets', 'Waiting for reply', '#/support?status=open', 'wait'],
      ['stock', lowStock.length, 'Low on stock', lowStock.slice(0, 3).map(p => p.name).join(', '), '#/inventory', 'bad'],
      ['enquiries', inbox.new, 'New enquiries', 'From the website contact form', '#/enquiries', 'info'],
      ['expired', licences.expired, 'Licences expired', 'Renew them as soon as you can', '#/compliance', 'bad'],
      ['expiring', licences.expiring, 'Licences expiring soon', `Within ${certificates.WARN_DAYS} days`, '#/compliance', 'wait']
    ];
    return { items:items.filter(([, count]) => count > 0).map(([key, count, label, detail, href, tone]) => ({ key, count, label, detail, href, tone })) };
  }

  async function system(){
    const [migrations, counts, size] = await Promise.all([
      db.query('SELECT name, applied_at FROM schema_migrations ORDER BY name'),
      db.one(`SELECT ${COUNTED.map(t => `(SELECT count(*) FROM ${t}) AS ${t}`).join(', ')}`),
      db.one('SELECT pg_database_size(current_database()) AS bytes').catch(() => null)
    ]);
    const gw = name => payments?.gateways.find(g => g.name === name) || null;
    const razorpay = gw('razorpay'), cashfree = gw('cashfree');
    const order = payments?.gateways.map(g => g.name) || [];
    const checks = [
      ['database', true, 'Database', db.kind === 'postgres' ? 'PostgreSQL server' : db.kind === 'local' ? 'Built-in database on this computer (backend/.data). Use DATABASE_URL in production.' : 'In memory (tests)', db.kind === 'postgres' ? 'ok' : 'wait'],
      ['razorpay', !!razorpay, 'Online payments: Razorpay', razorpay ? `Connected, ${razorpay.mode} mode${order.length > 1 ? ` · tried ${order.indexOf('razorpay') === 0 ? 'first' : 'second'}` : ''}` : 'Not set up (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET).', razorpay ? (razorpay.mode === 'live' ? 'ok' : 'wait') : 'wait'],
      ['webhook', !!config.razorpay?.webhookSecret, 'Razorpay webhook', config.razorpay?.webhookSecret ? 'Signed webhooks on' : 'No RAZORPAY_WEBHOOK_SECRET: payments are still checked when the customer or this panel looks', config.razorpay?.webhookSecret ? 'ok' : 'wait'],
      ['cashfree', !!cashfree, 'Online payments: Cashfree', cashfree ? `Connected, ${cashfree.mode === 'live' ? 'live' : 'sandbox'} mode${order.length > 1 ? ` · tried ${order.indexOf('cashfree') === 0 ? 'first' : 'second'}` : ''}${/^https:/.test(config.siteUrl || '') ? '' : ' · no https SITE_URL, so no webhooks: payments are checked when the customer or this panel looks'}` : 'Not set up (CASHFREE_CLIENT_ID, CASHFREE_CLIENT_SECRET). Optional: a second gateway the checkout uses when the first cannot take a payment.', cashfree ? (cashfree.mode === 'live' ? 'ok' : 'wait') : 'wait'],
      ['upi', !!config.merchant.upiId, 'Fallback UPI QR code', config.merchant.upiId ? `Shown when no payment gateway is set up (${config.merchant.upiId})` : 'No MERCHANT_UPI_ID', config.merchant.upiId ? 'ok' : 'wait'],
      ['smtp', !!mailer?.isReady, 'Email delivery (SMTP)', mailer?.isReady ? `${mailer.host}:${mailer.port} · from ${mailer.from}${mailer.notifyTo ? ` · alerts to ${mailer.notifyTo}` : ''}` : 'Not set up: set SMTP_HOST, SMTP_USER and SMTP_PASS in backend/.env (order, shipping, refund and support emails are off)', mailer?.isReady ? 'ok' : 'wait'],
      ['shiprocket', !!config.shiprocket, 'Shipping: Shiprocket',
        config.shiprocket
          ? `Set up (${config.shiprocket.pickups ? `warehouses ${config.shiprocket.pickups.join(', ')}` : 'every Shiprocket pickup address'}, each order from the nearest, ${!config.shiprocket.auto ? 'staff book each order' : payments?.live ? 'books each order the moment it is paid' : 'automatic booking paused while payments are in test mode'})${config.shiprocket.webhookToken ? '' : ' · no SHIPROCKET_WEBHOOK_TOKEN, so tracking updates do not arrive'} · test it on the Shipments page`
          : 'Not set up (SHIPROCKET_EMAIL, SHIPROCKET_PASSWORD): staff ship by hand with a courier and tracking number',
        config.shiprocket ? (config.shiprocket.webhookToken ? 'ok' : 'wait') : 'wait'],
      ['adminlogin', !!adminLoginCodes?.enabled(), 'Admin sign-in code',
        adminLoginCodes?.enabled()
          ? (adminLoginCodes.canEmail() ? 'Staff get a 6-digit code by email after their password'
            : 'On, but email (SMTP) is not set up, so nobody can sign in. Set up SMTP, or ADMIN_LOGIN_OTP=false.')
          : adminLoginCodes?.mode === 'off' ? 'Switched off (ADMIN_LOGIN_OTP=false): the password alone signs in. Turn it on before launch.'
          : 'Off: email (SMTP) is not set up, so the password alone signs in. Set up SMTP, or ADMIN_LOGIN_OTP=true.',
        adminLoginCodes?.enabled() && adminLoginCodes.canEmail() ? 'ok' : 'bad'],
      ['login', loginMode === 'twilio', 'Customer login codes', loginMode === 'twilio' ? 'Sent by SMS (Twilio Verify)' : loginMode === 'test' ? 'Test mode: the code is shown on screen. Turn off before launch.' : 'Off', loginMode === 'twilio' ? 'ok' : 'bad'],
      ...(() => { const c = chat?.status(); return [['chat', !!c?.on, 'Website chat assistant (Gemini)', !c?.on ? 'Off: set GEMINI_API_KEY (or GEMINI_API_KEYS) in the server settings' : c.mock ? `Mock mode (${c.model}): replies are not from Gemini` : `${c.model}, ${c.keys} key${c.keys === 1 ? '' : 's'} · limits: ${c.dailyLimit || 'no'} messages a day, ${c.perVisitorLimit || 'no limit'} per visitor`, c?.on && !c.mock ? 'ok' : 'wait']]; })()
    ].map(([key, on, label, detail, tone]) => ({ key, on, label, detail, tone }));
    const mem = process.memoryUsage();
    return {
      checks,
      database:{ kind:db.kind, bytes:size ? Number(size.bytes) : null, migrations:migrations.map(m => ({ name:m.name, at:m.applied_at })) },
      counts:Object.fromEntries(COUNTED.map(t => [t, Number(counts[t])])),
      server:{ node:process.version, platform:process.platform, uptimeSeconds:Math.round((Date.now() - started) / 1000), memoryMb:Math.round(mem.rss / 1048576), now:new Date().toISOString() }
    };
  }

  return { search, alerts, system };
}

export { createWorkspaceService };
