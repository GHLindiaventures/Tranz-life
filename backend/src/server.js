// Starts the TranzLife API: `npm start`, or `npm run dev` to restart whenever a file changes.
// Reads backend/.env, connects to the database, brings its tables up to date (and copies in the website's six
// products the first time), then listens.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createMailer } from './lib/mailer.js';
import { ConfigError, loadSettings } from './config.js';
import { connectDb } from './db/index.js';
import { migrate } from './db/migrate.js';
import { syncFirstOwner } from './modules/admin/admins.service.js';
import { chooseCodeSender } from './modules/auth/otp.js';
import { createCashfree } from './modules/payments/cashfree.client.js';
import { createRazorpay } from './modules/payments/razorpay.client.js';
import { createShiprocket } from './modules/shipping/shiprocket.client.js';
import { addBuiltInProducts } from './modules/products/products.service.js';

async function start() {
  const config = loadSettings();
  const db = await connectDb({ url: config.databaseUrl, dir: config.localDbDir });
  await migrate(db);
  await addBuiltInProducts(db);
  await syncFirstOwner(db, { email: config.adminEmail, password: config.adminPassword });
  const razorpay = config.razorpay ? createRazorpay(config.razorpay) : null;
  const cashfree = config.cashfree ? createCashfree(config.cashfree) : null;
  const shiprocket = config.shiprocket ? createShiprocket(config.shiprocket) : null;
  const codes = chooseCodeSender({ config, db, log: console });
  const mailer = createMailer({ smtp: config.smtp, log: console });
  const contactMailer = config.contactSmtp ? createMailer({ smtp: config.contactSmtp, log: console }) : null;
  const app = createApp({ db, config, razorpay, cashfree, shiprocket, codes, mailer, contactMailer });

  const server = app.listen(config.port, () => printSummary({ config, db, razorpay, cashfree, codes, mailer, contactMailer }));
  server.on('error', async err => {
    console.error(err.code === 'EADDRINUSE'
      ? `Port ${config.port} is already in use. Stop the existing server before starting a new one.`
      : err);
    mailer.close(); contactMailer?.close();
    await db.close().catch(() => {});
    process.exit(1);
  });
  // every minute: unpaid checkouts older than 30 minutes end, so they stop holding stock (orders.service.js expireUnpaid)
  let expiring = false;
  const expireTimer = setInterval(async () => {
    if (expiring) return;
    expiring = true;
    try { await app.locals.jobs.expireUnpaid(); }
    catch (err) { console.error('[orders] expiring unpaid checkouts failed:', err.message); }
    finally { expiring = false; }
  }, 60e3);
  expireTimer.unref();
  // every 5 minutes, with SHIPROCKET_AUTO=true: paid orders that have not shipped yet are booked with Shiprocket (each is
  // first tried the moment it is paid; this catches the ones that failed, retried every 30 minutes)
  let booking = false;
  const shipTimer = config.shiprocket?.auto ? setInterval(async () => {
    if (booking) return;
    booking = true;
    try { await app.locals.jobs.autoBookShipments(); }
    catch (err) { console.error('[shipping] automatic booking failed:', err.message); }
    finally { booking = false; }
  }, 5 * 60e3) : null;
  shipTimer?.unref();
  const stop = () => { clearInterval(expireTimer); if (shipTimer) clearInterval(shipTimer); server.close(async () => { mailer.close(); contactMailer?.close(); await db.close(); process.exit(0); }); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

// one line per part, saying what is on and what to set to turn the rest on
function printSummary({ config, db, razorpay, cashfree, codes, mailer, contactMailer = null }) {
  const say = line => console.log(`  ${line}`);
  const hasWeb = config.staticDir !== '' && existsSync(fileURLToPath(new URL('../../frontend/out/index.html', import.meta.url)));
  if (hasWeb) {
    console.log(`TranzLife Website & API running on http://localhost:${config.port}/`);
    say(`Website: http://localhost:${config.port}/`);
  } else {
    console.log(`TranzLife API on http://localhost:${config.port}/api`);
  }
  say(db.kind === 'postgres' ? 'Database: PostgreSQL (DATABASE_URL)' : `Database: local PostgreSQL in ${config.localDbDir}`);
  if (codes?.name === 'twilio') say(`Customer login: codes by SMS${codes.email ? ' and by email' : ''} through Twilio Verify${codes.email ? '' : ' (email login off: see TWILIO_VERIFY_EMAIL)'}`);
  else if (codes?.name === 'test') say('Customer login: TEST MODE (mobile and email). Codes show on the login screen; anyone can log in as anyone. Never use this on the live shop.');
  else say('Customer login: off. Set the TWILIO_ settings in backend/.env (or OTP_TEST_MODE=true to try it out).');
  if (razorpay) say(`Payments: Razorpay ${razorpay.mode === 'live' ? 'LIVE (real money)' : 'test mode (no real money)'}${razorpay.webhooks ? '' : '. Set RAZORPAY_WEBHOOK_SECRET so payments confirm even when the customer closes the page'}`);
  else say('Payments: Razorpay off. Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.');
  if (cashfree) say(`Payments: Cashfree ${cashfree.mode === 'live' ? 'LIVE (real money)' : 'sandbox (no real money)'}${/^https:/.test(config.siteUrl) ? '' : '. Set SITE_URL (https) so Cashfree can send its webhooks'}`);
  else say('Payments: Cashfree off. Set CASHFREE_CLIENT_ID and CASHFREE_CLIENT_SECRET to use it as well.');
  if (config.gateways.length > 1) say(`Gateway order: ${config.gateways.join(', then ')} (when one cannot take a payment, the next does; customers never see which)`);
  const livePay = razorpay?.mode === 'live' || cashfree?.mode === 'live';
  const autoShip = !config.shiprocket?.auto ? 'the admin books each order (SHIPROCKET_AUTO=true books them by itself)'
    : livePay ? 'books each order the moment it is paid' : 'automatic booking paused: payments are in test mode, so the admin books each order';
  if (config.shiprocket) say(`Shipping: Shiprocket (${config.shiprocket.pickups ? `warehouses ${config.shiprocket.pickups.map(n => `"${n}"`).join(', ')}` : 'every pickup address'}, each order from the nearest; ${autoShip})${config.shiprocket.webhookToken ? '' : '. Set SHIPROCKET_WEBHOOK_TOKEN so tracking updates arrive'}`);
  else say('Shipping: by hand (courier + tracking number). Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD to book couriers automatically.');
  if (mailer?.isReady) say(`Email (SMTP): ${mailer.from} via ${mailer.host}:${mailer.port}${mailer.notifyTo ? ` (team alerts -> ${mailer.notifyTo})` : ''}`);
  else say('Email: off. Set SMTP_HOST, SMTP_USER, SMTP_PASS (and SMTP_FROM) in backend/.env for order and shipping emails.');
  if (contactMailer?.isReady) say(`Contact form & email codes: ${contactMailer.from} via ${contactMailer.host}:${contactMailer.port}`);
  if (config.gemini?.mock) say(`Chat assistant: mock mode (${config.gemini.model})`);
  else if (config.gemini?.keys?.length) say(`Chat assistant: Gemini (${config.gemini.model}, ${config.gemini.keys.length} key${config.gemini.keys.length === 1 ? '' : 's'})`);
  else say('Chat assistant: off. Set GEMINI_API_KEY (or GEMINI_API_KEYS) in backend/.env.');
  const live = razorpay?.mode === 'live' || cashfree?.mode === 'live';
  if (live) say('Default card: off (live payment keys).');
  else say('Default card: 4111 1111 1111 1111, any future expiry, CVV 123 always pays (no money moves). Turned off by itself with live payment keys.');
  if (config.merchant.upiId) say(`Fallback QR code pays ${config.merchant.upiId}, but those payments do not confirm by themselves. Connect a payment gateway before going live.`);
  if (!config.merchant.upiId && !razorpay && !cashfree) say('NOT TAKING ORDERS: set the Razorpay or Cashfree keys and/or MERCHANT_UPI_ID.');
  const adminUrl = hasWeb
    ? `http://localhost:${config.port}/admin (origin: http://localhost:${config.port}/api/admin)`
    : config.webUrl
      ? `${config.webUrl}/admin`
      : `http://localhost:${config.port}/api/admin`;
  if (!config.adminPassword) say(`Admin panel: ${adminUrl} (staff sign in with their own accounts; to create the first owner, set ADMIN_PASSWORD)`);
  else say(`Admin panel: ${adminUrl}, first owner: ${config.adminEmail === 'owner' ? 'the password alone' : config.adminEmail}${config.adminPassword.length < 12 ? ' (warning: use a password of at least 12 characters)' : ''}`);
}

// what to do about the usual reasons the database cannot be reached
const DATABASE_HELP = {
  ECONNREFUSED: 'Nothing answers at the address in DATABASE_URL. Is PostgreSQL running? (Windows: Services → postgresql-x64-…)',
  ENOTFOUND: 'The server name in DATABASE_URL was not found. Check the address after the @.',
  '28P01': 'PostgreSQL refused the user name or password in DATABASE_URL. If the password has @ # / : ? or %, write them as %40 %23 %2F %3A %3F %25.',
  '3D000': 'The database named at the end of DATABASE_URL does not exist. Create it in pgAdmin (Databases → Create → Database).'
};

start().catch(err => {
  if (err instanceof ConfigError) console.error(err.message);
  else if (DATABASE_HELP[err.code]) console.error(`Could not connect to the database: ${err.message}\n  ${DATABASE_HELP[err.code]}`);
  else console.error(err);
  process.exit(1);
});
