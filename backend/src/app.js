// Builds the API. Each request goes through, in order:
//   1. security headers and CORS            (lib/http.js)
//   2. the Razorpay webhook and the admin panel's photo upload (raw bodies: a signature, an image)
//   3. JSON body parsing; POSTs must be JSON
//   4. who is logged in -> req.customer     (modules/auth/auth.middleware.js)
//   5. the routes of each module            (auth, customers, products, orders, admin)
//   6. the error handler -> { code, error }
// server.js starts it; the tests call createApp directly with an in-memory database.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { allowOrigin, errorHandler, securityHeaders } from './lib/http.js';
import { adminRoutes } from './modules/admin/admin.routes.js';
import { createAdminService } from './modules/admin/admins.service.js';
import { createWorkspaceService } from './modules/admin/workspace.service.js';
import { loadCustomer } from './modules/auth/auth.middleware.js';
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
import { createOrderAdminService } from './modules/orders/orders.admin.service.js';
import { ordersRoutes } from './modules/orders/orders.routes.js';
import { createOrderService } from './modules/orders/orders.service.js';
import { paymentsWebhookRoutes } from './modules/payments/payments.routes.js';
import { createPaymentService } from './modules/payments/payments.service.js';
import { productImageRoutes } from './modules/products/products.admin.routes.js';
import { productsRoutes } from './modules/products/products.routes.js';
import { createProductService } from './modules/products/products.service.js';
import { createReportService } from './modules/reports/reports.service.js';
<<<<<<< HEAD
=======
import { createReturnService } from './modules/returns/returns.service.js';
import { createSupportService } from './modules/support/support.service.js';
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240

// POSTs must be JSON: a browser cannot send JSON to another site without asking first, which stops forged requests
function jsonOnly(req, res, next) {
  if (req.method === 'POST' && !String(req.get('content-type') || '').includes('application/json')) {
    return res.status(415).json({ code: 'invalid', error: 'Send JSON.' });
  }
  req.body ??= {};
  next();
}

function createApp({ db, config, razorpay = null, codes = null, mailer = null, log = console }) {
  // the business rules, each given only what it needs
  const customers = createCustomerService({ db });
  const auth = createAuthService({ db, codes, log });
  const payments = createPaymentService({ db, razorpay, mailer, log });
  const products = createProductService({ db, log });
  const orders = createOrderService({ db, razorpay, payments, customers, products, merchant: config.merchant, mailer, log });
  // the admin panel's
  const admins = createAdminService({ db, firstOwner: { email: config.adminEmail, password: config.adminPassword }, log });
  const orderAdmin = createOrderAdminService({ db, payments, mailer, log });
  const customerAdmin = createCustomerAdminService({ db });
  const reports = createReportService({ db, products });
  const paymentAdmin = createPaymentAdminService({ db, razorpay });
  const enquiries = createEnquiryService({ db, mailer });
  const certificates = createCertificateService({ db });
<<<<<<< HEAD
  const loginMode = codes?.name || null;
  const workspace = createWorkspaceService({ db, products, enquiries, certificates, config, razorpay, loginMode });
=======
  const returns = createReturnService({ db, mailer, log });
  const support = createSupportService({ db, mailer, log });
  const loginMode = codes?.name || null;
  const workspace = createWorkspaceService({ db, products, enquiries, certificates, returns, support, config, razorpay, loginMode, mailer });
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);
  app.use('/api', securityHeaders, allowOrigin(config.allowedOrigin));

  app.get('/api/health', (req, res) => res.json({
    ok: true, database: db.kind, login: loginMode, smtp: !!mailer?.isReady, admin: !!config.adminPassword,
    payments: !!(config.merchant.upiId || razorpay), upiApps: !!razorpay, qr: !!config.merchant.upiId
  }));
  app.use('/api', paymentsWebhookRoutes({ payments }));
  app.use('/api', productImageRoutes({ db, products }), certificateDocumentRoutes({ db, certificates }));
  app.use('/api', express.json({ limit: '64kb' }), jsonOnly);
  app.use('/api', loadCustomer(db));
  app.use('/api', authRoutes({ auth, customers, crossSite: !!config.allowedOrigin }));
  app.use('/api', customersRoutes({ customers, loginMode, emailLogin: !!codes?.email }));
  app.use('/api', productsRoutes({ products }));
<<<<<<< HEAD
  app.use('/api', ordersRoutes({ orders }));
  app.use('/api', enquiriesRoutes({ enquiries }));
  app.use('/api', adminRoutes({ db, admins, orderAdmin, customerAdmin, products, reports, paymentAdmin, enquiries, certificates, workspace, log }));
=======
  app.use('/api', ordersRoutes({ orders, returns, support }));
  app.use('/api', enquiriesRoutes({ enquiries }));
  app.use('/api', adminRoutes({ db, admins, orderAdmin, customerAdmin, products, reports, paymentAdmin, enquiries, certificates, returns, support, workspace, mailer, log }));
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
  app.use('/api', (req, res) => res.status(404).json({ code: 'not_found', error: 'Not found.' }));

  const staticDir = config.staticDir ?? fileURLToPath(new URL('../../frontend/dist', import.meta.url));
  if (staticDir && existsSync(join(staticDir, 'index.html'))) {
    app.use('/assets', express.static(join(staticDir, 'assets'), { immutable: true, maxAge: '1y' }));
    const cleanPages = new Map([
      ['/admin/', 'admin.html'],
      ['/products/', 'products.html'],
      ['/product-details/', 'product-details.html'],
      ['/account/', 'account.html']
    ]);
    app.get(['/admin/', '/products/', '/product-details/', '/account/'], (req, res, next) => {
      const file = cleanPages.get(req.path);
      if (!file) return next();
      res.set({ 'Cache-Control': 'public, max-age=0, must-revalidate', 'X-Content-Type-Options': 'nosniff' });
      res.sendFile(join(staticDir, file));
    });
    app.use(express.static(staticDir, {
      extensions: ['html'],
      index: 'index.html',
      setHeaders(res, filePath) {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      }
    }));
  }

  app.use(errorHandler(log));
  // background work server.js runs on a timer (not part of any request)
  app.locals.jobs = { expireUnpaid: orders.expireUnpaid };
  return app;
}

export { createApp };
