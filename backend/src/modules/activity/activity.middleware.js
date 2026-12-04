// Writes the activity log for the admin panel's routes. After a change succeeds (a POST answered below 400) it adds
// one row, named from the URL by RULES, so the routes themselves need not know about the log. Passwords and tokens
// are never written, and long text is cut short. Signing in is logged by admin.routes.js itself.
import { insertActivity } from './activity.repo.js';

const SECRET = /password|token|secret|^current$|^next$/i;

// [URL inside /api/admin, entity, action]; the first group in the URL is the item's id
const RULES = [
  [/^\/orders\/([^/]+)\/(confirm|reject|delivery|ship|cancel|refund|notes)$/, 'order', m => `order.${m[2]}`],
  [/^\/products$/, 'product', () => 'product.create'],
  [/^\/products\/([^/]+)$/, 'product', () => 'product.update'],
  [/^\/products\/([^/]+)\/delete$/, 'product', () => 'product.delete'],
  [/^\/products\/([^/]+)\/image$/, 'product', () => 'product.image'],
  [/^\/products\/([^/]+)\/image\/delete$/, 'product', () => 'product.image_delete'],
  [/^\/products\/([^/]+)\/stock$/, 'stock', () => 'stock.change'],
  [/^\/products\/([^/]+)\/untrack$/, 'stock', () => 'stock.untrack'],
  [/^\/team$/, 'staff', () => 'staff.create'],
  [/^\/team\/([^/]+)$/, 'staff', () => 'staff.update'],
  [/^\/me\/password$/, 'staff', () => 'staff.password'],
  [/^\/enquiries\/([^/]+)$/, 'enquiry', () => 'enquiry.status'],
  [/^\/certificates$/, 'certificate', () => 'certificate.create'],
  [/^\/certificates\/([^/]+)$/, 'certificate', () => 'certificate.update'],
  [/^\/certificates\/([^/]+)\/delete$/, 'certificate', () => 'certificate.delete'],
<<<<<<< HEAD
  [/^\/certificates\/([^/]+)\/document$/, 'certificate', () => 'certificate.document']
=======
  [/^\/certificates\/([^/]+)\/document$/, 'certificate', () => 'certificate.document'],
  [/^\/returns\/([^/]+)\/(approve|reject|ship|complete|refund)$/, 'return', m => `return.${m[2]}`],
  [/^\/support\/([^/]+)\/(reply|status)$/, 'support', m => `support.${m[2]}`]
>>>>>>> 779e87a13cfd82e71b4d5de6b42e7823cabc3240
];

// which change a URL is ({ entity, entityId, action }), or null for one that is not logged
function describeChange(path){
  for (const [re, entity, action] of RULES){
    const m = re.exec(path);
    if (m) return { entity, entityId:m[1] ? decodeURIComponent(m[1]) : '', action:action(m) };
  }
  return null;
}

// what was sent, without secrets, short enough for a table cell (a photo or document itself is not kept)
function summarise(body){
  if (!body || typeof body !== 'object' || Buffer.isBuffer(body)) return {};
  const out = {};
  for (const [k, v] of Object.entries(body).slice(0, 12)){
    if (SECRET.test(k) || v === undefined) continue;
    out[k] = typeof v === 'string' ? v.slice(0, 200) : (v === null || typeof v !== 'object') ? v : JSON.stringify(v).slice(0, 200);
  }
  return out;
}

// after requireAdmin (req.admin). `base`: the part of the path before /orders…, when mounted above /api/admin.
// The row is written just before a successful answer is sent (the routes answer with res.json), so whoever made the
// change sees it in the log straight away. A failure to log is reported but never fails the change itself.
function recordActivity(db, { base = '', log = console } = {}){
  return (req, res, next) => {
    const path = base && req.path.startsWith(base) ? req.path.slice(base.length) : req.path;
    const change = req.method === 'POST' ? describeChange(path) : null;
    if (change){
      const json = res.json.bind(res);
      res.json = body => {
        if (res.statusCode >= 400) return json(body);
        // req.body is read now: a raw upload's body is only parsed after this middleware
        insertActivity(db, req.admin, { ...change, detail:summarise(req.body) })
          .catch(err => log.error('[activity]', err))
          .finally(() => json(body));
        return res;
      };
    }
    next();
  };
}

export { recordActivity, describeChange };
