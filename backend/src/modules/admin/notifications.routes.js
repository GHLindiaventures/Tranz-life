// The admin panel's Notifications page (mounted by admin.routes.js behind the sign-in). Read-only.
//   GET /api/admin/notifications?kind=&page=     -> { rows, page, pages, pageSize, total, now }
//        kind: order | return | support | enquiry | review (empty: everything)
//   GET /api/admin/notifications/count?since=ISO -> { count, now }   how many came in after `since` (the menu's number)
import { Router } from 'express';
import { countNotificationsSince, KINDS, listNotifications } from './notifications.repo.js';

const PAGE_SIZE = 10;

function notificationsRoutes({ db }){
  const r = Router();
  r.get('/notifications', async (req, res) => {
    const now = new Date().toISOString();
    const kind = KINDS.includes(req.query.kind) ? req.query.kind : '';
    const page = Math.max(1, Math.min(10000, Number.parseInt(req.query.page, 10) || 1));
    const { rows, total } = await listNotifications(db, { kind }, { limit:PAGE_SIZE, offset:(page - 1) * PAGE_SIZE });
    res.json({ rows, page, pages:Math.max(1, Math.ceil(total / PAGE_SIZE)), pageSize:PAGE_SIZE, total, now });
  });
  r.get('/notifications/count', async (req, res) => {
    const now = new Date();
    const since = new Date(String(req.query.since || ''));
    res.json({ count:Number.isNaN(since.getTime()) ? 0 : await countNotificationsSince(db, since), now:now.toISOString() });
  });
  return r;
}

export { notificationsRoutes };
