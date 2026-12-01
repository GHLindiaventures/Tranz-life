// The admin panel: its page and files, signing in, the staff member's own account, the Team page, and (behind the
// sign-in) the routes of each area: reports.routes.js, orders.admin.routes.js, products.admin.routes.js and
// customers.admin.routes.js.
//   GET  /api/admin                      the panel (one page; its scripts and styles come from /api/admin/assets/)
//   GET  /api/admin/assets/:file
//   POST /api/admin/login                { email, password } -> { token, expiresAt, admin }   (email empty: the first owner)
//   POST /api/admin/logout
//   GET  /api/admin/me                   -> { admin }
//   POST /api/admin/me/password          { current, next }
//   GET  /api/admin/team                 -> { team }                                                    (owner)
//   POST /api/admin/team                 { name, email, role, password } -> { admin }                   (owner)
//   POST /api/admin/team/:id             { name?, email?, role?, active?, password? } -> { admin }      (owner)
import { readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { Router } from 'express';
import { notFound } from '../../lib/errors.js';
import { rateLimit } from '../../lib/http.js';
import { requireAdmin, requireOwner } from '../auth/auth.middleware.js';
import { endSession } from '../auth/sessions.js';
import { customersAdminRoutes } from '../customers/customers.admin.routes.js';
import { ordersAdminRoutes } from '../orders/orders.admin.routes.js';
import { productsAdminRoutes } from '../products/products.admin.routes.js';
import { reportsRoutes } from '../reports/reports.routes.js';

const PANEL = new URL('./panel/', import.meta.url);
const TYPES = { js:'text/javascript; charset=utf-8', css:'text/css; charset=utf-8', svg:'image/svg+xml' };
const ASSET_NAME = /^[a-z0-9-]+\.(js|css|svg)$/;
// the panel's files, listed once at start: only these names are ever read from disk
const ASSETS = new Set(readdirSync(new URL('assets/', PANEL)).filter(f => ASSET_NAME.test(f)));
// the page runs only its own files and talks only to this server
const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data: blob:; "
  + "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

async function sendPage(res){
  res.set({ 'Content-Type':'text/html; charset=utf-8', 'Content-Security-Policy':CSP, 'X-Frame-Options':'DENY', 'X-Robots-Tag':'noindex, nofollow' });
  res.send(await readFile(new URL('index.html', PANEL), 'utf8'));
}

// a panel file; no-cache lets the browser keep it but ask whether it changed (the answer is a quick 304)
async function sendAsset(req, res){
  const name = req.params.file;
  if (!ASSETS.has(name)) throw notFound();
  res.set({ 'Content-Type':TYPES[name.split('.').pop()], 'Cache-Control':'no-cache' });
  res.send(await readFile(new URL(`assets/${name}`, PANEL)));
}

function adminRoutes({ db, admins, orderAdmin, customerAdmin, products, reports }){
  const r = Router();
  const limitLogin = rateLimit(10, 15 * 60e3, 'Too many sign-in attempts. Wait 15 minutes and try again.');

  r.get('/admin', (req, res) => sendPage(res));
  r.get('/admin/assets/:file', sendAsset);
  r.post('/admin/login', async (req, res) => {
    limitLogin(req.ip);
    res.json(await admins.signIn(req.body.email, req.body.password));
  });

  // everything below needs a signed-in staff member (req.admin)
  const panel = Router();
  panel.use(requireAdmin(db));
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
  panel.use(reportsRoutes({ reports }), ordersAdminRoutes({ orderAdmin }), productsAdminRoutes({ products }), customersAdminRoutes({ customerAdmin }));
  r.use('/admin', panel);

  return r;
}

export { adminRoutes };
