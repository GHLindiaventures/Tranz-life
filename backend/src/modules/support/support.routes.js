// Admin routes for dedicated Order Support tickets.
import { Router } from 'express';

function supportAdminRoutes({ support }){
  const r = Router();

  r.get('/support', async (req, res) => res.json(await support.list(req.query)));
  r.get('/support/:id', async (req, res) => res.json({ ticket:await support.detail(req.params.id) }));
  r.post('/support/:id/reply', async (req, res) => res.json({ ticket:await support.reply(req.params.id, req.body, req.admin) }));
  r.post('/support/:id/status', async (req, res) => res.json({ ticket:await support.setStatus(req.params.id, req.body, req.admin) }));

  return r;
}

export { supportAdminRoutes };
