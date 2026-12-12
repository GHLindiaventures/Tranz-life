// The API as a serverless function, for hosts that run one function per request instead of a server that keeps
// running (Vercel: api/index.js at the repo root, which vercel.json sends every /api request to).
// It is the same app server.js starts, built once per warm instance and reused until the host retires it.
//
// It needs DATABASE_URL (a hosted Postgres such as Neon): a function has no disk to keep the local database on.
// Until the backend can start, every /api request answers 503 and the website carries on as it does with no backend
// (the built-in catalogue, no login); the reason is written to the host's function logs.
import { createApp } from './app.js';
import { loadSettings } from './config.js';
import { connectDb } from './db/index.js';
import { createMailer } from './lib/mailer.js';
import { migrate } from './db/migrate.js';
import { syncFirstOwner } from './modules/admin/admins.service.js';
import { chooseCodeSender } from './modules/auth/otp.js';
import { createCashfree } from './modules/payments/cashfree.client.js';
import { createRazorpay } from './modules/payments/razorpay.client.js';
import { addBuiltInProducts } from './modules/products/products.service.js';

async function build({ settings, connect, log }){
  const config = settings();
  if (!config.databaseUrl) throw new Error('DATABASE_URL is not set. Add the hosted Postgres connection string to the environment variables.');
  const db = await connect(config);
  await migrate(db, log);
  await addBuiltInProducts(db);
  await syncFirstOwner(db, { email:config.adminEmail, password:config.adminPassword }, log);
  const razorpay = config.razorpay ? createRazorpay(config.razorpay) : null;
  const cashfree = config.cashfree ? createCashfree(config.cashfree) : null;
  const codes = chooseCodeSender({ config, db, log });
  const mailer = createMailer({ smtp:config.smtp, log });
  const contactMailer = config.contactSmtp ? createMailer({ smtp:config.contactSmtp, log }) : null;
  // trustProxy: the host's proxy sits in front and sets the client's address; staticDir: the host serves the website
  return createApp({ db, config:{ ...config, trustProxy:true, staticDir:'' }, razorpay, cashfree, codes, mailer, contactMailer, log });
}

function unavailable(res){
  res.statusCode = 503;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ code:'unavailable', error:'The shop is not available right now. Please try again later.' }));
}

// settings and connect are swappable so the handler can be tried against an in-memory database
function createHandler({ settings = loadSettings, connect = config => connectDb({ url:config.databaseUrl }), log = console } = {}){
  let ready = null;
  return async function handler(req, res){
    // a failed start is not kept: the next request tries again (after the settings are fixed, or the database is back)
    ready ||= build({ settings, connect, log }).catch(err => { ready = null; throw err; });
    let app;
    try { app = await ready; }
    catch(err){
      log.error(`[api] could not start: ${err.message}`);
      return unavailable(res);
    }
    return app(req, res);
  };
}

export { createHandler };
