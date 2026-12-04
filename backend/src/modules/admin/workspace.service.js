// What the admin panel's frame needs on every page:
//   search(q)  the search box (Ctrl+K): orders, customers and products matching some words
//   alerts()   the bell and the dashboard's "Needs your attention": work waiting, stock running out, new enquiries,
//              licences running out
//   system()   the System health page: the database, the settings that switch features on, and the server
import { searchCustomers } from '../customers/customers.repo.js';
import { countOrdersByView, searchOrders } from '../orders/orders.repo.js';

const NEEDS_STOCK = ['low', 'out', 'oversold'];
<<<<<<< HEAD
const COUNTED = ['orders', 'customers', 'products', 'admins', 'enquiries', 'certificates', 'activity_log'];
const started = Date.now();
const words = q => String(q ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);

function createWorkspaceService({ db, products, enquiries, certificates, config, razorpay, loginMode }){
=======
const COUNTED = ['orders', 'customers', 'products', 'admins', 'enquiries', 'certificates', 'return_requests', 'order_support', 'activity_log'];
const started = Date.now();
const words = q => String(q ?? '').trim().replace(/\s+/g, ' ').slice(0, 80);

function createWorkspaceService({ db, products, enquiries, certificates, returns, support, config, razorpay, loginMode, mailer = null }){
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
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
<<<<<<< HEAD
    const [orders, catalogue, inbox, licences] = await Promise.all([
      countOrdersByView(db), products.adminList(), enquiries.counts(), certificates.expiring()]);
=======
    const [orders, cancelRefundRow, catalogue, inbox, licences, retCounts, supCounts] = await Promise.all([
      countOrdersByView(db),
      db.one("SELECT count(*) AS n FROM orders WHERE status = 'cancelled' AND paid_at IS NOT NULL AND refunded_at IS NULL"),
      products.adminList(), enquiries.counts(), certificates.expiring(),
      returns ? returns.counts() : Promise.resolve({ requested:0, refund_due:0 }),
      support ? support.counts() : Promise.resolve({ open:0 })]);
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
    const lowStock = catalogue.filter(p => p.status === 'active' && NEEDS_STOCK.includes(p.stockStatus));
    const items = [
      ['verify', orders.verifying, 'Payments to verify', 'Pending payment confirmation', '#/orders?status=verifying', 'wait'],
      ['pack', orders.to_pack, 'Orders to pack', 'Paid, not packed yet', '#/orders?status=to_pack', 'wait'],
      ['ship', orders.to_ship, 'Ready to ship', 'Packed, waiting for the courier', '#/orders?status=to_ship', 'info'],
<<<<<<< HEAD
      ['refund', orders.refund_due, 'Refunds due', 'Cancelled after payment', '#/orders?status=refund_due', 'bad'],
=======
      ['refund', Number(cancelRefundRow.n), 'Refunds due', 'Cancelled after payment', '#/orders?status=refund_due', 'bad'],
      ['returns', retCounts.requested || 0, 'Return / replacement requests', 'Waiting for review', '#/returns?status=requested', 'wait'],
      ['return_refund', retCounts.refund_due || 0, 'Return refunds due', 'Approved or completed returns', '#/returns?status=refund_due', 'bad'],
      ['support', supCounts.open || 0, 'Order support tickets', 'Waiting for reply', '#/support?status=open', 'wait'],
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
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
    const razorpayMode = razorpay ? (/^rzp_live_/.test(config.razorpay?.keyId || '') ? 'live' : 'test') : null;
    const checks = [
      ['database', true, 'Database', db.kind === 'postgres' ? 'PostgreSQL server' : db.kind === 'local' ? 'Built-in database on this computer (backend/.data). Use DATABASE_URL in production.' : 'In memory (tests)', db.kind === 'postgres' ? 'ok' : 'wait'],
      ['razorpay', !!razorpay, 'Online payments (Razorpay)', razorpay ? `Connected, ${razorpayMode} mode` : 'Not set up: checkout uses fallback UPI QR and test card mode; add Razorpay keys for live UPI & Card confirmation.', razorpay ? (razorpayMode === 'live' ? 'ok' : 'wait') : 'wait'],
      ['webhook', !!config.razorpay?.webhookSecret, 'Razorpay webhook', config.razorpay?.webhookSecret ? 'Signed webhooks on' : 'No RAZORPAY_WEBHOOK_SECRET: payments are still checked when the customer or this panel looks', config.razorpay?.webhookSecret ? 'ok' : 'wait'],
      ['upi', !!config.merchant.upiId, 'Fallback UPI QR code', config.merchant.upiId ? `Shown when Razorpay is off (${config.merchant.upiId})` : 'No MERCHANT_UPI_ID', config.merchant.upiId ? 'ok' : 'wait'],
      ['smtp', !!mailer?.isReady, 'Email delivery (SMTP)', mailer?.isReady ? `${mailer.host}:${mailer.port} · from ${mailer.from}${mailer.notifyTo ? ` · alerts to ${mailer.notifyTo}` : ''}` : 'Not set up: set SMTP_HOST, SMTP_USER and SMTP_PASS in backend/.env (order, shipping, refund and support emails are off)', mailer?.isReady ? 'ok' : 'wait'],
      ['login', loginMode === 'twilio', 'Customer login codes', loginMode === 'twilio' ? 'Sent by SMS (Twilio Verify)' : loginMode === 'test' ? 'Test mode: the code is shown on screen. Turn off before launch.' : 'Off', loginMode === 'twilio' ? 'ok' : 'bad']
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
