// Messages from the website's contact form.
// The website (enquiriesRoutes):
//   POST /api/enquiries                 { name, email, topic, message (or msg) } -> { ok }    at most 5 per visitor per 10 min
// The admin panel (enquiriesAdminRoutes, mounted by admin.routes.js behind the sign-in):
//   GET  /api/admin/enquiries?status=new|handled|spam|all&q=&page=   -> { enquiries, counts, page, pages, total }
//   POST /api/admin/enquiries/:id       { status: new | handled | spam } -> { enquiry }
import { Router } from 'express';
import { rateLimit } from '../../lib/http.js';

function enquiriesRoutes({ enquiries }){
  const r = Router();
  const limit = rateLimit(5, 10 * 60e3, 'You have sent several messages already. Please wait a few minutes and try again.');
  r.post('/enquiries', async (req, res) => {
    limit(req.ip);
    res.status(201).json(await enquiries.submit(req.body));
  });
  return r;
}

function enquiriesAdminRoutes({ enquiries }){
  const r = Router();
  r.get('/enquiries', async (req, res) => res.json(await enquiries.list(req.query)));
  r.post('/enquiries/:id', async (req, res) => res.json(await enquiries.setStatus(req.params.id, String(req.body.status ?? ''), req.admin)));
  return r;
}

export { enquiriesRoutes, enquiriesAdminRoutes };
