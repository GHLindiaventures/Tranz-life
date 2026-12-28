// Builds the API. Each request goes through, in order:
//   1. security headers and CORS            (lib/http.js)
//   2. the payment gateways' webhooks and the admin panel's photo upload (raw bodies: a signature, an image)
//   3. JSON body parsing; POSTs must be JSON
//   4. who is logged in -> req.customer     (modules/auth/auth.middleware.js)
//   5. the routes of each module            (auth, customers, products, orders, admin)
//   6. the error handler -> { code, error }
// server.js starts it; the tests call createApp directly with an in-memory database.
import { existsSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import express from 'express';
import { allowOrigin, errorHandler, securityHeaders } from './lib/http.js';
import { adminRoutes } from './modules/admin/admin.routes.js';
import { createAdminLoginCodes } from './modules/admin/admin-login-code.js';
import { createAdminService } from './modules/admin/admins.service.js';
import { createWorkspaceService } from './modules/admin/workspace.service.js';
import { loadCustomer } from './modules/auth/auth.middleware.js';
import { chatRoutes } from './modules/chat/chat.routes.js';
import { createChatService } from './modules/chat/chat.service.js';
import { certificateDocumentRoutes } from './modules/compliance/certificates.routes.js';
import { createCertificateService } from './modules/compliance/certificates.service.js';
import { enquiriesRoutes } from './modules/enquiries/enquiries.routes.js';
import { createEnquiryService } from './modules/enquiries/enquiries.service.js';
import { createPaymentAdminService } from './modules/payments/payments.admin.service.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createCustomerAdminService } from './modules/customers/customers.admin.service.js';
import { customersRoutes } from './modules/customers/customers.routes.js';
import { createCustomerService } from './modules/customers/customers.service.js';
import { createEmailVerification } from './modules/customers/email-verification.js';
import { createOrderAdminService } from './modules/orders/orders.admin.service.js';
import { ordersRoutes } from './modules/orders/orders.routes.js';
import { createOrderService } from './modules/orders/orders.service.js';
import { createGateways } from './modules/payments/gateways.js';
import { paymentsWebhookRoutes } from './modules/payments/payments.routes.js';
import { createPaymentService } from './modules/payments/payments.service.js';
import { productImageRoutes } from './modules/products/products.admin.routes.js';
import { productsRoutes } from './modules/products/products.routes.js';
import { createProductService } from './modules/products/products.service.js';
import { storiesRoutes, storyImageRoutes } from './modules/stories/stories.routes.js';
import { createStoryService } from './modules/stories/stories.service.js';
import { createIndexNow } from './modules/seo/indexnow.js';
import { canonicalHost, seoRoutes } from './modules/seo/seo.routes.js';
import { createSeoService } from './modules/seo/seo.service.js';
import { createShells } from './modules/seo/seo.shell.js';
import { createReportService } from './modules/reports/reports.service.js';
import { createReturnService } from './modules/returns/returns.service.js';
import { createSupportService } from './modules/support/support.service.js';
import { shippingWebhookRoutes } from './modules/shipping/shipping.routes.js';
import { createShippingRates } from './modules/shipping/shipping.rates.js';
import { createShippingService } from './modules/shipping/shipping.service.js';

// POSTs must be JSON: a browser cannot send JSON to another site without asking first, which stops forged requests
function jsonOnly(req, res, next) {
  if (req.method === 'POST' && !String(req.get('content-type') || '').includes('application/json')) {
    return res.status(415).json({ code: 'invalid', error: 'Send JSON.' });
  }
  req.body ??= {};
  next();
}

// razorpay, cashfree: the payment gateways' API clients (razorpay.client.js, cashfree.client.js), or null when not set up
// shiprocket: the courier aggregator's API client (shipping/shiprocket.client.js), or null when not set up
function createApp({ db, config, razorpay = null, cashfree = null, shiprocket = null, codes = null, mailer = null, contactMailer = null, log = console }) {
  // info@tranzlife.in sends the email-verification codes and the contact form emails; every other email uses mailer
  const infoMailer = contactMailer?.isReady ? contactMailer : mailer;
  // the business rules, each given only what it needs
  const customers = createCustomerService({ db });
  const auth = createAuthService({ db, codes, log });
  const emailVerification = createEmailVerification({ db, mailer: infoMailer, testMode: !!config.otpTestMode, log });
  // the gateways that are set up, in the order the checkout tries them (PAYMENT_GATEWAYS)
  const gateways = createGateways({ order: config.gateways || ['razorpay', 'cashfree'], clients: { razorpay, cashfree }, db, siteUrl: config.siteUrl || '', log });
  // a paid order goes on to the courier by itself (SHIPROCKET_AUTO=true: shipping.service.js afterPaid)
  const payments = createPaymentService({ db, gateways, mailer, onPaid: ref => shipping.afterPaid(ref), log });
  const products = createProductService({ db, log });
  // search engines and AI assistants: the stories and products as pages they can read (modules/seo); a changed story is announced
  const seoConfig = config.seo || {};
  const indexNow = createIndexNow({ key: seoConfig.indexNowKey, siteUrl: seoConfig.siteUrl, log });
  let seo = null;
  const stories = createStoryService({ db, log, changed: id => (seo && indexNow.enabled ? indexNow.submit(seo.storyPaths(id)) : null) });
  // the delivery charge from the customer's PIN code (Shiprocket's courier rates; the old flat fee when it is not set up)
  const rates = createShippingRates({ db, shiprocket, settings: config.shiprocket || {}, log });
  // cash on delivery (with Shiprocket, unless SHIPROCKET_COD=false): a confirmed COD order goes on to the courier too
  const orders = createOrderService({ db, razorpay, payments, customers, products, rates, merchant: config.merchant,
    cod: !!config.shiprocket?.cod, onConfirmed: ref => shipping.afterPaid(ref), mailer, log });
  // the admin panel's
  const admins = createAdminService({ db, firstOwner: { email: config.adminEmail, password: config.adminPassword }, log });
  // the second step of signing in: a 6-digit code by email (sent from info@, like the customers' email codes)
  const adminLoginCodes = createAdminLoginCodes({ db, mailer: infoMailer, mode: config.adminLoginOtp || 'auto', log });
  const orderAdmin = createOrderAdminService({ db, payments, mailer, courierBooking: !!shiprocket, log });
  const shipping = createShippingService({ db, shiprocket, settings: config.shiprocket || {}, rates, mailer, livePayments: payments.live, log });
  const customerAdmin = createCustomerAdminService({ db });
  const reports = createReportService({ db, products });
  const paymentAdmin = createPaymentAdminService({ db, online: gateways.length > 0 });
  const enquiries = createEnquiryService({ db, mailer: infoMailer });
  const chat = createChatService({ db, products, gemini: config.gemini, log });
  const certificates = createCertificateService({ db });
  const returns = createReturnService({ db, mailer, log });
  const support = createSupportService({ db, mailer, log });
  const loginMode = codes?.name || null;
  const workspace = createWorkspaceService({ db, products, enquiries, certificates, returns, support, config, payments, loginMode, mailer, chat, adminLoginCodes });

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use(canonicalHost({ siteUrl: config.seo?.siteUrl || '' }));
  // gzip pages, scripts, styles, JSON, the sitemap and llms.txt (a 700 KB script goes out as ~200 KB). Live chat
  // streams (text/event-stream) are left alone so each message reaches the browser at once.
  app.use(compression({
    threshold: 1024,
    filter: (req, res) => !/text\/event-stream/.test(String(req.headers.accept || '') + String(res.getHeader('Content-Type') || ''))
      && compression.filter(req, res)
  }));
  app.use('/api', securityHeaders, allowOrigin(config.allowedOrigin));

  app.get('/api/health', (req, res) => res.json({
    ok: true, database: db.kind, login: loginMode, smtp: !!mailer?.isReady, admin: !!config.adminPassword,
    payments: !!(config.merchant.upiId || gateways.length), upiApps: gateways.length > 0, qr: !!config.merchant.upiId
  }));
  app.use('/api', paymentsWebhookRoutes({ payments }), shippingWebhookRoutes({ shipping }));
  app.use('/api', productImageRoutes({ db, products }), storyImageRoutes({ db, stories }), certificateDocumentRoutes({ db, certificates }));
  app.use('/api', express.json({ limit: '64kb' }), jsonOnly);
  app.use('/api', loadCustomer(db));
  app.use('/api', authRoutes({ auth, customers, crossSite: !!config.allowedOrigin }));
  app.use('/api', customersRoutes({ customers, emailVerification, loginMode, emailLogin: !!codes?.email }));
  app.use('/api', productsRoutes({ products }), storiesRoutes({ stories }));
  app.use('/api', ordersRoutes({ orders, returns, support }));
  app.use('/api', enquiriesRoutes({ enquiries }));
  app.use('/api', chatRoutes({ chat, enquiries, support }));
  const staticDir = config.staticDir ?? fileURLToPath(new URL('../../frontend/out', import.meta.url));
  const hasWeb = Boolean(staticDir && existsSync(join(staticDir, 'index.html')));
  const adminPageUrl = config.staticDir === ''
    ? '/admin/'
    : !hasWeb && config.webUrl
      ? `${config.webUrl}/admin`
      : '/admin/';

  app.use('/api', adminRoutes({ db, admins, loginCodes: adminLoginCodes, orderAdmin, shipping, customerAdmin, products, stories, reports, paymentAdmin, enquiries, certificates, returns, support, workspace, chat, mailer, adminPageUrl, log }));
  app.use('/api', (req, res) => res.status(404).json({ code: 'not_found', error: 'Not found.' }));

  // the stories and products as pages for search engines and AI assistants, the sitemap and llms.txt (modules/seo)
  seo = createSeoService({ products, stories, shells: createShells({ origin: seoConfig.shellOrigin, log }), siteUrl: seoConfig.siteUrl, log });
  app.use(seoRoutes({ seo, log }));

  if (hasWeb) {
    const rootDir = resolve(staticDir);
    const rootPrefix = rootDir.endsWith(sep) ? rootDir : `${rootDir}${sep}`;
    app.use('/assets', express.static(join(staticDir, 'assets'), { immutable: true, maxAge: '1y' }));
    // Next.js puts a content hash in every file name under /_next/static, so browsers may keep them for a year
    app.use('/_next/static', express.static(join(staticDir, '_next', 'static'), { immutable: true, maxAge: '1y', fallthrough: false }));
    // the page templates the SEO pages are made from (modules/seo) are never pages of their own
    app.use('/_shell', (req, res, next) => { res.set('X-Robots-Tag', 'noindex, nofollow'); next(); });
    // Next.js static export writes foo.html alongside a foo/ directory of RSC payload files (__next.*);
    // serve the matching .html file directly before express.static 301-redirects foo -> foo/ -> 404.
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      const rel = req.path === '/' ? 'index' : req.path.replace(/^\/+|\/+$/g, '');
      if (!rel || extname(rel) || rel.split('/').some(s => !s || s === '.' || s === '..')) return next();
      const htmlPath = resolve(rootDir, `${rel}.html`);
      if (!htmlPath.startsWith(rootPrefix)) return next();
      try {
        if (!statSync(htmlPath).isFile()) return next();
      } catch {
        return next();
      }
      res.set({ 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Content-Type-Options': 'nosniff' });
      res.sendFile(htmlPath);
    });
    app.use(express.static(staticDir, {
      extensions: ['html'],
      index: 'index.html',
      setHeaders(res, filePath) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      }
    }));
  } else if (config.webUrl) {
    app.get(/^\/(?:admin|account|stories|policies|sitemap|about|benefits|process|science|contact)(?:\/.*)?$/, (req, res) => {
      res.redirect(302, `${config.webUrl}${req.originalUrl}`);
    });
  }

  app.use(errorHandler(log));
  // background work server.js runs on a timer (not part of any request)
  app.locals.jobs = { expireUnpaid: orders.expireUnpaid, autoBookShipments: shipping.autoBook };
  return app;
}

export { createApp };
