// The admin panel's dashboard (mounted by admin.routes.js behind the sign-in).
//   GET /api/admin/dashboard?range=hour|day|month|year   -> today, the work waiting, the orders chart, best sellers,
//                                                           the latest orders and products running low
import { Router } from 'express';

function reportsRoutes({ reports }){
  const r = Router();
  r.get('/dashboard', async (req, res) => res.json(await reports.dashboard(String(req.query.range || 'day'))));
  return r;
}

export { reportsRoutes };
