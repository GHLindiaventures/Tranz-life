// The admin panel's dashboard and Sales analytics pages (mounted by admin.routes.js behind the sign-in).
//   GET /api/admin/dashboard?range=hour|day|month|year   -> today, the work waiting, the orders chart, best sellers,
//                                                           the latest orders and products running low
//   GET /api/admin/overview?range=                       -> the dashboard for one range, vs the period before
//   GET /api/admin/analytics?range=                      -> the analytics page
//   GET /api/admin/analytics/export?range=&report=sales|products|customers   a CSV file          (owner)
//        range: today | 7d | 30d | 90d | month | 365d | custom (with from=YYYY-MM-DD&to=YYYY-MM-DD)
import { Router } from 'express';
import { sendCsv } from '../../lib/csv.js';
import { requireOwner } from '../auth/auth.middleware.js';

function reportsRoutes({ reports }){
  const r = Router();
  r.get('/dashboard', async (req, res) => res.json(await reports.dashboard(String(req.query.range || 'day'))));
  r.get('/overview', async (req, res) => res.json(await reports.overview(req.query)));
  r.get('/analytics', async (req, res) => res.json(await reports.analytics(req.query)));
  r.get('/analytics/export', requireOwner, async (req, res) => {
    const { name, csv } = await reports.analyticsCsv(req.query);
    sendCsv(res, name, csv);
  });
  return r;
}

export { reportsRoutes };
