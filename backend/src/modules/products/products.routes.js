// The catalogue for the website (public).
//   GET /api/products              -> { products, maxQty, currency }   what is on sale, at what price, how many can be bought
//   GET /api/products/:id/image    a product's photo (products added on the admin panel). ?v=<imageVersion> may be
//                                  cached for a year, because a new photo gets a new version.
import { Router } from 'express';
import { notFound } from '../../lib/errors.js';

function productsRoutes({ products }){
  const r = Router();

  r.get('/products', async (req, res) => res.json(await products.shopCatalogue()));

  r.get('/products/:id/reviews', async (req, res) => res.json(await products.productReviews(req.params.id)));

  r.get('/products/:id/image', async (req, res) => {
    const img = await products.image(req.params.id);
    if (!img) throw notFound('This product has no photo.');
    res.set({
      'Content-Type':img.contentType,
      'Cache-Control':req.query.v ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
      'Content-Security-Policy':"default-src 'none'",
      'Cross-Origin-Resource-Policy':'cross-origin'
    });
    res.send(img.data);
  });

  return r;
}

export { productsRoutes };
