// The admin panel's Activity log page (mounted by admin.routes.js behind the sign-in). Read-only: nothing in the log
// can be changed or deleted from the panel.
//   GET /api/admin/activity?entity=&page=   -> { rows, page, pages, total }
//        entity: order | product | stock | staff | enquiry | certificate (empty: everything)
import { Router } from 'express';
import { listActivity } from './activity.repo.js';

const PAGE_SIZE = 50;
<<<<<<< HEAD
const ENTITIES = ['order', 'product', 'stock', 'staff', 'enquiry', 'certificate'];
=======
const ENTITIES = ['order', 'product', 'stock', 'staff', 'enquiry', 'certificate', 'return', 'support'];
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240

function activityRoutes({ db }){
  const r = Router();
  r.get('/activity', async (req, res) => {
    const entity = ENTITIES.includes(req.query.entity) ? req.query.entity : '';
    const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
    const { rows, total } = await listActivity(db, { entity }, { limit:PAGE_SIZE, offset:(page - 1) * PAGE_SIZE });
    res.json({ rows, page, pages:Math.max(1, Math.ceil(total / PAGE_SIZE)), total });
  });
  return r;
}

export { activityRoutes };
