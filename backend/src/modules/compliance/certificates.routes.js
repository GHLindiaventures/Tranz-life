// The admin panel's Licences & certificates page (mounted by admin.routes.js behind the sign-in). Everyone signed in
// can see them and open the documents; adding, changing, uploading and deleting need an owner.
//   GET  /api/admin/certificates                  -> { certificates, kinds, warnDays }
//   POST /api/admin/certificates                  { name, kind, number, issuer, issuedOn, expiresOn, products, notes }  (owner)
//   POST /api/admin/certificates/:id              the same fields -> { certificate }                                 (owner)
//   POST /api/admin/certificates/:id/delete                                                                          (owner)
//   GET  /api/admin/certificates/:id/document     the file itself
//   POST /api/admin/certificates/:id/document     the file itself (PDF, JPG or PNG up to 5 MB; its name in the
//                                                 X-File-Name header) (certificateDocumentRoutes, owner)
import express, { Router } from 'express';
import { recordActivity } from '../activity/activity.middleware.js';
import { requireAdmin, requireOwner } from '../auth/auth.middleware.js';

function certificatesAdminRoutes({ certificates }){
  const r = Router();
  r.get('/certificates', async (req, res) => res.json(await certificates.list()));
  r.post('/certificates', requireOwner, async (req, res) => res.status(201).json(await certificates.create(req.body)));
  r.post('/certificates/:id', requireOwner, async (req, res) => res.json(await certificates.update(req.params.id, req.body)));
  r.post('/certificates/:id/delete', requireOwner, async (req, res) => res.json(await certificates.remove(req.params.id)));
  r.get('/certificates/:id/document', async (req, res) => {
    const doc = await certificates.document(req.params.id);
    res.set({ 'Content-Type':doc.type, 'Content-Disposition':`inline; filename="${doc.name}"`, 'Content-Security-Policy':"default-src 'none'" });
    res.send(doc.data);
  });
  return r;
}

// The upload sends the file itself, not JSON, so app.js mounts this before the JSON-only rule (like product photos).
function certificateDocumentRoutes({ db, certificates }){
  const r = Router();
  const file = express.raw({ type:() => true, limit:'5mb' });
  r.post('/admin/certificates/:id/document', requireAdmin(db), requireOwner, recordActivity(db, { base:'/admin' }), file, async (req, res) => {
    res.json(await certificates.saveDocument(req.params.id, Buffer.isBuffer(req.body) ? req.body : null, req.get('x-file-name')));
  });
  return r;
}

export { certificatesAdminRoutes, certificateDocumentRoutes };
