// The admin panel: its page and files, signing in, the staff member's own account, the Team page, and (behind the
// sign-in) the routes of each area: reports.routes.js, orders.admin.routes.js, products.admin.routes.js and
// customers.admin.routes.js.
//   GET  /api/admin                      the panel (one page; its scripts and styles come from /api/admin/assets/)
//   GET  /api/admin/assets/:file
//   POST /api/admin/login                { email, password } -> { token, expiresAt, admin }   (email empty: the first owner)
//                                        with the emailed sign-in code on (ADMIN_LOGIN_OTP, admin-login-code.js) there is no
//                                        token yet: -> { step:'code', challenge, to, resendIn, expiresMinutes }, and
//   POST /api/admin/login/verify         { challenge, code } -> { token, expiresAt, admin }
//   POST /api/admin/logout
//   GET  /api/admin/me                   -> { admin }
//   POST /api/admin/me/password          { current, next }
//   GET  /api/admin/team                 -> { team }                                                    (owner)
//   POST /api/admin/team                 { name, email, role, password } -> { admin }                   (owner)
//   POST /api/admin/team/:id             { name?, email?, role?, active?, password? } -> { admin }      (owner)
//   GET  /api/admin/search?q=            -> { orders, customers, products }   the search box (Ctrl+K)
//   GET  /api/admin/alerts               -> { items }                         the bell: work waiting, stock, enquiries, licences
//   GET  /api/admin/system               -> { checks, database, counts, server }   System health
// and the routes of each area: reports, orders, products, customers, payments, enquiries, certificates, activity.
// Every change made behind the sign-in is written to the activity log (activity.middleware.js).
//
// The panel is the website's own admin page (admin.html + src/admin/, built by Vite and served
// at /admin). The backend also serves the same scripts at /api/admin, straight from src/admin/, under a strict CSP,
// so the panel works from the API server alone too.
import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { Router } from 'express';
import { testSmtpEmail } from '../../lib/email-templates.js';
import { badRequest, notFound, unavailable } from '../../lib/errors.js';
import { validEmail } from '../../lib/shared.js';
import { rateLimit } from '../../lib/http.js';
import { recordActivity } from '../activity/activity.middleware.js';
import { insertActivity } from '../activity/activity.repo.js';
import { activityRoutes } from '../activity/activity.routes.js';
import { requireAdmin, requireOwner } from '../auth/auth.middleware.js';
import { endSession } from '../auth/sessions.js';
import { certificatesAdminRoutes } from '../compliance/certificates.routes.js';
import { customersAdminRoutes } from '../customers/customers.admin.routes.js';
import { enquiriesAdminRoutes } from '../enquiries/enquiries.routes.js';
import { ordersAdminRoutes } from '../orders/orders.admin.routes.js';
import { paymentsAdminRoutes } from '../payments/payments.admin.routes.js';
import { productsAdminRoutes } from '../products/products.admin.routes.js';
import { storiesAdminRoutes } from '../stories/stories.routes.js';
import { reportsRoutes } from '../reports/reports.routes.js';
import { returnsAdminRoutes } from '../returns/returns.routes.js';
import { supportAdminRoutes } from '../support/support.routes.js';

const PAGE = new URL('../../../../frontend/admin.html', import.meta.url);
const SCRIPTS = new URL('../../../../frontend/src/admin/', import.meta.url);
const TYPES = { js:'text/javascript; charset=utf-8', css:'text/css; charset=utf-8', svg:'image/svg+xml' };
const ASSET_NAME = /^[a-z0-9-]+\.(js|css|svg)$/;
// the panel's files, listed once at start: only these names are ever read from disk
const ASSETS = new Set(readdirSync(SCRIPTS).filter(f => ASSET_NAME.test(f)));
// the page runs only its own files and talks only to this server
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data: blob:; "
  + "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

// the website's admin.html, pointed at /api/admin/assets/ and without the web font (the CSP allows this server only)
let page = null;
async function panelPage(){
  page ??= (await readFile(PAGE, 'utf8'))
    .replaceAll('./src/admin/', '/api/admin/assets/')
    .replace(/^\s*<link rel="(?:preconnect|stylesheet)" href="https:\/\/fonts\.[^>]*>\r?\n/gm, '');
  return page;
}

async function sendPage(res){
  res.set({ 'Content-Type':'text/html; charset=utf-8', 'Content-Security-Policy':CSP, 'X-Frame-Options':'DENY', 'X-Robots-Tag':'noindex, nofollow' });
  res.send(await panelPage());
}

// a panel file; no-cache lets the browser keep it but ask whether it changed (the answer is a quick 304)
async function sendAsset(req, res){
  const name = req.params.file;
  if (!ASSETS.has(name)) throw notFound();
  res.set({ 'Content-Type':TYPES[name.split('.').pop()], 'Cache-Control':'no-cache' });
  res.send(await readFile(new URL(name, SCRIPTS)));
}

function adminRoutes({ db, admins, loginCodes, orderAdmin, customerAdmin, products, stories, reports, paymentAdmin, enquiries, certificates, returns, support, workspace, mailer = null, log = console }){
  const r = Router();
  const limitLogin = rateLimit(10, 15 * 60e3, 'Too many sign-in attempts. Wait 15 minutes and try again.');
  const limitCode = rateLimit(15, 15 * 60e3, 'Too many wrong codes. Wait 15 minutes and try again.');

  // a signed-in staff member: the session, and a line in the activity log
  async function signedIn(admin){
    const session = await admins.completeSignIn(admin);
    await insertActivity(db, session.admin, { action:'staff.login', entity:'staff', entityId:session.admin.email }).catch(err => log.error('[activity]', err));
    return session;
  }

  r.get('/admin', (req, res) => sendPage(res));
  r.get('/admin/assets/:file', sendAsset);
  // step 1: the password. With the emailed code on (loginCodes.enabled()) the answer is { step:'code', challenge, … } and
  // no token yet; with it off, the token straight away.
  r.post('/admin/login', async (req, res) => {
    limitLogin(req.ip);
    const admin = await admins.authenticate(req.body.email, req.body.password);
    if (!loginCodes.enabled()) return res.json(await signedIn(admin));
    res.json(await loginCodes.issue(admin, req.ip));
  });
  // step 2: the 6-digit code from the email (and the challenge step 1 gave) -> the token
  r.post('/admin/login/verify', async (req, res) => {
    limitCode(req.ip);
    const adminId = await loginCodes.verify(req.body.challenge, req.body.code);
    res.json(await signedIn(await admins.activeAdmin(adminId)));
  });

  // everything below needs a signed-in staff member (req.admin), and every change is logged
  const panel = Router();
  panel.use(requireAdmin(db), recordActivity(db, { log }));
  panel.post('/logout', async (req, res) => {
    await endSession(db, req.adminToken);
    res.json({ ok:true });
  });
  panel.get('/me', (req, res) => res.json({ admin:req.admin }));
  panel.post('/me/password', async (req, res) => {
    res.json(await admins.changeOwnPassword(req.admin, req.body.current, req.body.next, req.adminToken));
  });
  panel.get('/team', requireOwner, async (req, res) => res.json({ team:await admins.team() }));
  panel.post('/team', requireOwner, async (req, res) => res.status(201).json({ admin:await admins.addStaff(req.body) }));
  panel.post('/team/:id', requireOwner, async (req, res) => {
    res.json({ admin:await admins.updateStaff(req.admin, req.params.id, req.body, req.adminToken) });
  });
  panel.get('/search', async (req, res) => res.json(await workspace.search(req.query.q)));
  panel.get('/alerts', async (req, res) => res.json(await workspace.alerts()));
  panel.get('/system', async (req, res) => res.json(await workspace.system()));
  // sends a test email, to check the SMTP settings (owners only): to the address given, else the owner's own, else the team inbox
  panel.post('/system/test-email', requireOwner, async (req, res) => {
    if (!mailer?.isReady) throw unavailable('Email delivery (SMTP) is not set up in backend/.env.');
    const fallback = validEmail(req.admin?.email) ? req.admin.email : mailer.notifyTo;
    const to = String(req.body?.to || fallback || '').trim().toLowerCase();
    if (!validEmail(to)) throw badRequest('Enter a valid recipient email address.');
    await mailer.send(testSmtpEmail({ to, from:mailer.from, host:mailer.host }));
    res.json({ ok:true, to });
  });
  panel.use(reportsRoutes({ reports }), ordersAdminRoutes({ orderAdmin }), productsAdminRoutes({ products }), storiesAdminRoutes({ stories }), customersAdminRoutes({ customerAdmin }),
    paymentsAdminRoutes({ paymentAdmin }), enquiriesAdminRoutes({ enquiries }), certificatesAdminRoutes({ certificates }),
    returnsAdminRoutes({ returns }), supportAdminRoutes({ support }), activityRoutes({ db }));
  r.use('/admin', panel);

  return r;
}

export { adminRoutes };
