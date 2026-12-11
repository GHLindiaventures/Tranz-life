// Stories for the website (public) and the admin panel's Stories page.
//   GET  /api/stories                          -> { stories }  the stories readers can see, newest first (no article text)
//   GET  /api/stories/:id                      -> story        one of them, with its article text (body)
//   GET  /api/stories/:id/image                a story's uploaded cover photo (?v=<imageVersion>: cached for a year)
//   GET  /api/stories/photos/:photoId          a photo inside an article (never changes: cached for a year)
//   GET  /api/admin/stories                    -> { stories }  every story, hidden ones too (no article text)
//   POST /api/admin/stories                    { title, category, excerpt, body, minutes, date, status, productId, coverAlt } (owner)
//   GET  /api/admin/stories/:id                -> story
//   POST /api/admin/stories/:id                { the fields to change } -> story                                    (owner)
//   POST /api/admin/stories/:id/delete                                                                              (owner)
//   POST /api/admin/stories/:id/image          the cover photo itself: JPG, PNG or WebP up to 2 MB (storyImageRoutes, owner)
//   POST /api/admin/stories/:id/image/delete                                                                        (owner)
//   POST /api/admin/stories/:id/photos         a photo for inside the article -> { photoId }   (storyImageRoutes, owner)
import express, { Router } from 'express';
import { notFound } from '../../lib/errors.js';
import { recordActivity } from '../activity/activity.middleware.js';
import { requireAdmin, requireOwner } from '../auth/auth.middleware.js';

function sendImage(res, img, cacheForever){
  res.set({
    'Content-Type':img.contentType,
    'Cache-Control':cacheForever ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
    'Content-Security-Policy':"default-src 'none'",
    'Cross-Origin-Resource-Policy':'cross-origin'
  });
  res.send(img.data);
}

function storiesRoutes({ stories }){
  const r = Router();
  r.get('/stories', async (req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.json(await stories.shopList());
  });
  r.get('/stories/photos/:photoId', async (req, res) => {
    const img = await stories.photo(req.params.photoId);
    if (!img) throw notFound('That photo was not found.');
    sendImage(res, img, true);
  });
  r.get('/stories/:id', async (req, res) => {
    res.set('Cache-Control', 'no-cache');
    res.json(await stories.shopStory(req.params.id));
  });
  r.get('/stories/:id/image', async (req, res) => {
    const img = await stories.image(req.params.id);
    if (!img) throw notFound('This story has no photo.');
    sendImage(res, img, !!req.query.v);
  });
  return r;
}

function storiesAdminRoutes({ stories }){
  const r = Router();
  r.get('/stories', async (req, res) => res.json({ stories:await stories.adminList() }));
  r.post('/stories', requireOwner, async (req, res) => res.status(201).json(await stories.create(req.body, req.admin)));
  r.get('/stories/:id', async (req, res) => res.json(await stories.adminStory(req.params.id)));
  r.post('/stories/:id', requireOwner, async (req, res) => res.json(await stories.update(req.params.id, req.body, req.admin)));
  r.post('/stories/:id/delete', requireOwner, async (req, res) => res.json(await stories.remove(req.params.id, req.admin)));
  r.post('/stories/:id/image/delete', requireOwner, async (req, res) => res.json(await stories.removeImage(req.params.id)));
  return r;
}

// photo uploads send the image itself, not JSON, so app.js mounts these before the JSON-only rule
function storyImageRoutes({ db, stories }){
  const r = Router();
  const photo = express.raw({ type:() => true, limit:'2mb' });
  const guard = [requireAdmin(db), requireOwner, recordActivity(db, { base:'/admin' }), photo];
  const bytes = req => Buffer.isBuffer(req.body) ? req.body : null;
  r.post('/admin/stories/:id/image', ...guard, async (req, res) => res.json(await stories.saveImage(req.params.id, bytes(req))));
  r.post('/admin/stories/:id/photos', ...guard, async (req, res) => res.json(await stories.addPhoto(req.params.id, bytes(req))));
  return r;
}

export { storiesRoutes, storiesAdminRoutes, storyImageRoutes };
