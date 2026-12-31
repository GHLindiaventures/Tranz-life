// The admin panel: its page and files, signing in, the staff member's own account, the Team page, and (behind the
// sign-in) the routes of each area: reports.routes.js, orders.admin.routes.js, products.admin.routes.js and
// customers.admin.routes.js.
//   GET  /api/admin                      sends the browser to the panel (the website's /admin page)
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
//   POST /api/admin/team/:id/delete      -> { ok }   the account is gone for good, its history stays   (owner)
//   GET  /api/admin/me/login-code        -> { on, canChange, canEmail }   is the emailed code asked for on my account
//   POST /api/admin/me/login-code        { on } -> the same
//   GET  /api/admin/search?q=            -> { orders, customers, products }   the search box (Ctrl+K)
//   GET  /api/admin/alerts               -> { items }                         the bell: work waiting, stock, enquiries, licences
//   GET  /api/admin/system               -> { checks, database, counts, server }   System health
// and the routes of each area: reports, orders, products, customers, payments, enquiries, certificates, activity,
// notifications.
// Every change made behind the sign-in is written to the activity log (activity.middleware.js).
//
// The panel is the website's own admin page (frontend/, Next.js), served at /admin. /api/admin sends the browser there.
import { Router } from 'express';
import { testSmtpEmail } from '../../lib/email-templates.js';
import { badRequest, unavailable } from '../../lib/errors.js';
import { validEmail } from '../../lib/shared.js';
import { rateLimit } from '../../lib/http.js';
import { recordActivity } from '../activity/activity.middleware.js';
import { insertActivity } from '../activity/activity.repo.js';
import { activityRoutes } from '../activity/activity.routes.js';
import { notificationsRoutes } from './notifications.routes.js';
import { requireAdmin, requireOwner } from '../auth/auth.middleware.js';
import { endSession } from '../auth/sessions.js';
import { certificatesAdminRoutes } from '../compliance/certificates.routes.js';
import { customersAdminRoutes } from '../customers/customers.admin.routes.js';
import { enquiriesAdminRoutes } from '../enquiries/enquiries.routes.js';
import { ordersAdminRoutes } from '../orders/orders.admin.routes.js';
import { shippingAdminRoutes } from '../shipping/shipping.routes.js';
import { paymentsAdminRoutes } from '../payments/payments.admin.routes.js';
import { productsAdminRoutes } from '../products/products.admin.routes.js';
import { storiesAdminRoutes } from '../stories/stories.routes.js';
import { reportsRoutes } from '../reports/reports.routes.js';
import { returnsAdminRoutes } from '../returns/returns.routes.js';
import { supportAdminRoutes } from '../support/support.routes.js';

function adminRoutes({ db, admins, loginCodes, orderAdmin, shipping = null, customerAdmin, products, stories, reports, paymentAdmin, enquiries, certificates, returns, support, workspace, chat = null, mailer = null, adminPageUrl = '/admin/', log = console }){
  const r = Router();
  const limitLogin = rateLimit(10, 15 * 60e3, 'Too many sign-in attempts. Wait 15 minutes and try again.');
  const limitCode = rateLimit(15, 15 * 60e3, 'Too many wrong codes. Wait 15 minutes and try again.');

  // a signed-in staff member: the session, and a line in the activity log
  async function signedIn(admin){
    const session = await admins.completeSignIn(admin);
    await insertActivity(db, session.admin, { action:'staff.login', entity:'staff', entityId:session.admin.email }).catch(err => log.error('[activity]', err));
    return session;
  }

  // the panel itself is the website's /admin page
  r.get('/admin', (req, res) => res.redirect(302, adminPageUrl));
  // step 1: the password. With the emailed code on (loginCodes.enabled(admin)) the answer is { step:'code', challenge, … } and
  // no token yet; with it off, the token straight away.
  r.post('/admin/login', async (req, res) => {
    limitLogin(req.ip);
    const admin = await admins.authenticate(req.body.email, req.body.password);
    if (!await loginCodes.enabled(admin)) return res.json(await signedIn(admin));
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
  panel.post('/team/:id/delete', requireOwner, async (req, res) => {
    const { name, email, role } = await admins.removeStaff(req.admin, req.params.id);
    req.body = { name, email, role };   // for the activity log: afterwards the id alone says nothing
    res.json({ ok:true });
  });
  panel.get('/me/login-code', async (req, res) => res.json(await loginCodes.setting(req.admin)));
  panel.post('/me/login-code', async (req, res) => res.json(await loginCodes.setOn(req.admin, req.body.on)));
  panel.get('/search', async (req, res) => res.json(await workspace.search(req.query.q)));
  panel.get('/alerts', async (req, res) => res.json(await workspace.alerts()));
  panel.get('/system', async (req, res) => res.json(await workspace.system()));
  panel.get('/chat-analytics', requireOwner, async (req, res) => {
    res.json(await (chat?.analytics ? chat.analytics(req.query.days) : { days:7, totals:{}, topics:[], byDay:[], today:{ used:0, dailyLimit:0, perVisitorLimit:0, keys:0 } }));
  });
  // sends a test email, to check the SMTP settings (owners only): to the address given, else the owner's own, else the team inbox
  panel.post('/system/test-email', requireOwner, async (req, res) => {
    if (!mailer?.isReady) throw unavailable('Email delivery (SMTP) is not set up in backend/.env.');
    const fallback = validEmail(req.admin?.email) ? req.admin.email : mailer.notifyTo;
    const to = String(req.body?.to || fallback || '').trim().toLowerCase();
    if (!validEmail(to)) throw badRequest('Enter a valid recipient email address.');
    await mailer.send(testSmtpEmail({ to, from:mailer.from, host:mailer.host }));
    res.json({ ok:true, to });
  });
  panel.use(reportsRoutes({ reports }), ordersAdminRoutes({ orderAdmin }), ...(shipping ? [shippingAdminRoutes({ shipping })] : []), productsAdminRoutes({ products }), storiesAdminRoutes({ stories }), customersAdminRoutes({ customerAdmin }),
    paymentsAdminRoutes({ paymentAdmin }), enquiriesAdminRoutes({ enquiries }), certificatesAdminRoutes({ certificates }),
    returnsAdminRoutes({ returns }), supportAdminRoutes({ support }), activityRoutes({ db }), notificationsRoutes({ db }));
  r.use('/admin', panel);

  return r;
}

export { adminRoutes };
