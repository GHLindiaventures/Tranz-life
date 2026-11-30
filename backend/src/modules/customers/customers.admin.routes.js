// The admin panel's Customers pages (mounted by admin.routes.js behind the sign-in).
//   GET /api/admin/customers?q=&page=     -> { customers, page, pages, total }   newest first, with order counts
//   GET /api/admin/customers/export?q=    a CSV file                              (owner)
//   GET /api/admin/customers/:id          -> { customer, addresses, orders }
import { Router } from 'express';
import { sendCsv } from '../../lib/csv.js';
import { requireOwner } from '../auth/auth.middleware.js';

function customersAdminRoutes({ customerAdmin }){
  const r = Router();
  r.get('/customers', async (req, res) => res.json(await customerAdmin.list(req.query)));
  r.get('/customers/export', requireOwner, async (req, res) => sendCsv(res, 'customers', await customerAdmin.exportCsv(req.query)));
  r.get('/customers/:id', async (req, res) => res.json(await customerAdmin.detail(req.params.id)));
  return r;
}

export { customersAdminRoutes };
