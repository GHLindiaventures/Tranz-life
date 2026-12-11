// Customer and Admin routes for Returns & Replacements.
import { Router } from 'express';
import { requireOwner } from '../auth/auth.middleware.js';

function returnsAdminRoutes({ returns }){
  const r = Router();

  r.get('/returns', async (req, res) => res.json(await returns.list(req.query)));
  r.get('/returns/:id', async (req, res) => res.json({ request:await returns.detail(req.params.id) }));
  r.post('/returns/:id/approve', async (req, res) => res.json({ request:await returns.approve(req.params.id, req.body, req.admin) }));
  r.post('/returns/:id/reject', async (req, res) => res.json({ request:await returns.reject(req.params.id, req.body, req.admin) }));
  r.post('/returns/:id/ship', async (req, res) => res.json({ request:await returns.ship(req.params.id, req.body, req.admin) }));
  r.post('/returns/:id/complete', async (req, res) => res.json({ request:await returns.complete(req.params.id, req.body, req.admin) }));
  r.post('/returns/:id/refund', requireOwner, async (req, res) => res.json({ request:await returns.recordRefund(req.params.id, req.body, req.admin) }));

  return r;
}

export { returnsAdminRoutes };
