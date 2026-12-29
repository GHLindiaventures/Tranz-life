// The backend's settings, read once from the environment (backend/.env on your computer) and checked.
// Nothing else reads process.env: every part of the backend gets its settings from the object this returns.
import { fileURLToPath } from 'node:url';
import { validEmail } from './lib/shared.js';

const RAZORPAY_KEY = /^rzp_(test|live)_[A-Za-z0-9]+$/;
const GATEWAYS = ['razorpay', 'cashfree'];
const CASHFREE_ENVS = ['sandbox', 'production'];
const TWILIO_ACCOUNT = /^AC[0-9a-fA-F]{32}$/;
const TWILIO_SERVICE = /^VA[0-9a-fA-F]{32}$/;
const DEFAULT_CONTACT_EMAIL = 'info@tranzlife.in';

class ConfigError extends Error {
  constructor(problems){ super(`Please fix backend/.env:\n  - ${problems.join('\n  - ')}`); this.name = 'ConfigError'; }
}

function loadConfig(env = process.env){
  const get = key => String(env[key] ?? '').trim();
  const problems = [];

  const razorpay = readRazorpay(get, problems);
  const cashfree = readCashfree(get, problems);
  const gateways = readGatewayOrder(get, problems, { razorpay, cashfree });
  const twilio = readTwilio(get, problems);
  const shiprocket = readShiprocket(get, problems);
  const smtp = readSmtp(get, problems);
  // info@tranzlife.in: sends only the contact form emails and the email-verification codes (empty: the main sender does)
  const contactSmtp = readSmtp(get, problems, 'CONTACT_SMTP_');
  const orderFrom = readFrom(get('SMTP_ORDER_FROM'), 'SMTP_ORDER_FROM', problems);
  const allowedOrigin = get('ALLOWED_ORIGIN').replace(/\/+$/, '');
  if (allowedOrigin && !/^https?:\/\/[^/]+$/.test(allowedOrigin)) problems.push('ALLOWED_ORIGIN should be just the website address, like https://tranzlife.in');
  const adminEmail = get('ADMIN_EMAIL').toLowerCase();
  if (adminEmail && !validEmail(adminEmail)) problems.push(`ADMIN_EMAIL "${adminEmail}" does not look like an email address.`);
  const adminNotifyEmail = get('ADMIN_NOTIFY_EMAIL').toLowerCase();
  if (adminNotifyEmail && !validEmail(adminNotifyEmail)) problems.push(`ADMIN_NOTIFY_EMAIL "${adminNotifyEmail}" does not look like an email address.`);
  // the address the website's contact form reaches: new enquiries are emailed here, and customers' replies come here
  const contactEmail = (get('CONTACT_EMAIL') || DEFAULT_CONTACT_EMAIL).toLowerCase();
  if (!validEmail(contactEmail)) problems.push(`CONTACT_EMAIL "${contactEmail}" does not look like an email address.`);

  const seo = readSeo(get, problems);
  // the emailed sign-in code of the admin panel: true (always), false (never), empty: when email (SMTP) is set up
  const adminOtpRaw = get('ADMIN_LOGIN_OTP').toLowerCase();
  if (!['', 'true', 'false'].includes(adminOtpRaw)) problems.push('ADMIN_LOGIN_OTP must be true, false or empty.');

  if (problems.length) throw new ConfigError(problems);
  // the website's public address: links in emails, and where Cashfree sends its webhooks (SITE_URL, else ALLOWED_ORIGIN)
  const siteUrl = (get('SITE_URL') || allowedOrigin).replace(/\/+$/, '');
  // the team inbox for new order / support alerts: ADMIN_NOTIFY_EMAIL, else ADMIN_EMAIL (enquiries: CONTACT_EMAIL)
  if (smtp) smtp.notifyTo = adminNotifyEmail || adminEmail || '';
  if (smtp) smtp.contactTo = contactEmail;
  // the customer's "order confirmed" email alone goes out from this address (empty: SMTP_FROM, like every other email)
  if (smtp) smtp.orderFrom = orderFrom || smtp.from;
  // the website address used for links in emails ("Track your order"): SITE_URL, else ALLOWED_ORIGIN, else this server
  const linkUrl = siteUrl || `http://localhost:${Number(get('PORT')) || 8787}`;
  if (smtp) smtp.siteUrl = linkUrl;
  if (contactSmtp) Object.assign(contactSmtp, { notifyTo:contactEmail, contactTo:contactEmail, siteUrl:linkUrl });
  return {
    port:Number(get('PORT')) || 8787,
    trustProxy:get('TRUST_PROXY') === 'true',
    // API_ONLY=true (set by `npm run dev`): answer /api only; the website comes from the Next.js dev server on 5173
    ...(get('API_ONLY') === 'true' ? { staticDir:'' } : {}),
    webUrl: (get('WEB_URL') || (get('API_ONLY') === 'true' ? 'http://localhost:5173' : '')).replace(/\/+$/, ''),
    allowedOrigin,
    databaseUrl:get('DATABASE_URL'),
    localDbDir:get('LOCAL_DB_DIR') || fileURLToPath(new URL('../.data/db', import.meta.url)),
    merchant:{ name:get('MERCHANT_NAME') || 'TranzLife Biosciences' },
    siteUrl,
    seo,
    razorpay,
    cashfree,
    // the payment gateways that are set up, in the order the checkout tries them
    gateways,
    twilio,
    shiprocket,
    smtp,
    contactSmtp,
    otpTestMode:get('OTP_TEST_MODE') === 'true',
    gemini:readGemini(get),
    // the first owner of the admin panel, created at the first sign-in while there are no staff accounts yet
    // (ADMIN_EMAIL empty: they sign in with the password alone, as "owner")
    adminEmail:adminEmail || 'owner',
    adminPassword:get('ADMIN_PASSWORD'),
    // 'on' | 'off' | 'auto' (asked for when SMTP is set up): modules/admin/admin-login-code.js
    adminLoginOtp:adminOtpRaw === 'true' ? 'on' : adminOtpRaw === 'false' ? 'off' : 'auto'
  };
}

// backend/.env (when there is one) under the real environment, which wins, then the checked settings
function loadSettings(){
  try { process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url))); }
  catch(err){ if (err.code !== 'ENOENT') throw err; }
  return loadConfig(process.env);
}

// Search engines and AI assistants (modules/seo). SEO_SITE_URL: the one address every page is filed under (canonical),
// https://tranzlife.in unless set. SEO_SHELL_ORIGIN: where the built page templates can be fetched from when they are not
// on this server's disk (Vercel: the site's own public address, set from VERCEL_PROJECT_PRODUCTION_URL). INDEXNOW_KEY: the
// key of the file published at /<key>.txt; set, a changed story is announced to Bing and the other IndexNow engines.
function readSeo(get, problems){
  const siteUrl = (get('SEO_SITE_URL') || 'https://tranzlife.in').replace(/\/+$/, '');
  if (!/^https?:\/\/[^/]+$/.test(siteUrl)) problems.push('SEO_SITE_URL should be just the website address, like https://tranzlife.in');
  const vercelHost = get('VERCEL_PROJECT_PRODUCTION_URL');
  const shellOrigin = (get('SEO_SHELL_ORIGIN') || (vercelHost ? `https://${vercelHost}` : '')).replace(/\/+$/, '');
  if (shellOrigin && !/^https?:\/\/[^/]+$/.test(shellOrigin)) problems.push('SEO_SHELL_ORIGIN should be just a website address, like https://tranzlife.in');
  const indexNowKey = get('INDEXNOW_KEY');
  if (indexNowKey && !/^[A-Za-z0-9-]{8,128}$/.test(indexNowKey)) problems.push('INDEXNOW_KEY should be 8 to 128 letters, numbers or dashes.');
  return { siteUrl, shellOrigin, indexNowKey };
}

function readRazorpay(get, problems){
  const keyId = get('RAZORPAY_KEY_ID'), keySecret = get('RAZORPAY_KEY_SECRET');
  if (!keyId && !keySecret) return null;
  if (!keyId || !keySecret) problems.push('Set both RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or neither.');
  else if (!RAZORPAY_KEY.test(keyId)) problems.push(`RAZORPAY_KEY_ID "${keyId}" does not look like a Razorpay key (rzp_test_… or rzp_live_…).`);
  return { keyId, keySecret, webhookSecret:get('RAZORPAY_WEBHOOK_SECRET') };
}

// Cashfree Payments: Dashboard -> Developers -> API Keys. CASHFREE_ENV is sandbox (test keys, no real money, the
// default) or production.
function readCashfree(get, problems){
  const clientId = get('CASHFREE_CLIENT_ID'), clientSecret = get('CASHFREE_CLIENT_SECRET');
  const env = (get('CASHFREE_ENV') || 'sandbox').toLowerCase();
  if (!clientId && !clientSecret) return null;
  if (!clientId || !clientSecret) problems.push('Set both CASHFREE_CLIENT_ID and CASHFREE_CLIENT_SECRET, or neither.');
  if (!CASHFREE_ENVS.includes(env)) problems.push(`CASHFREE_ENV must be sandbox or production (got "${env}").`);
  return { clientId, clientSecret, env };
}

// PAYMENT_GATEWAYS: the order the checkout tries the gateways in: "razorpay,cashfree" (the default since 2026-12-22: the
// page's own UPI and Card tabs, no separate "Pay securely" window step). Set "cashfree,razorpay" to bring Cashfree's window back. Cashfree is a hosted
// checkout, so it only works as the FIRST gateway; listed after Razorpay it is not used. When the first one cannot take the payment (down, or refused), the next one does. Only the
// gateways whose keys are set are used.
function readGatewayOrder(get, problems, keys){
  const raw = get('PAYMENT_GATEWAYS').toLowerCase();
  const listed = raw ? raw.split(',').map(s => s.trim()).filter(Boolean) : ['razorpay', 'cashfree'];
  const unknown = listed.filter(g => !GATEWAYS.includes(g));
  if (unknown.length) problems.push(`PAYMENT_GATEWAYS can list only ${GATEWAYS.join(' and ')} (got "${unknown.join(', ')}").`);
  return [...new Set(listed)].filter(g => GATEWAYS.includes(g) && keys[g]);
}

// Shipping through Shiprocket (modules/shipping). All empty: off (staff ship by hand with the "Ship…" form).
//   SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD   the API user (Shiprocket → Settings → API → Configure)
//   SHIPROCKET_PICKUP_LOCATIONS              the warehouses to ship from: empty (default) = every pickup address in
//                                            Shiprocket, each order from the nearest; or their names, comma-separated
//                                            (SHIPROCKET_PICKUP_LOCATION, one name, still works)
//   SHIPROCKET_WEBHOOK_TOKEN                 the token set on the webhook in Shiprocket (x-api-key)
//   SHIPROCKET_AUTO=true                     book every paid order by itself, the moment it is paid (only with live
//                                            payment keys); else: the admin's "Book courier" button
//   SHIPROCKET_BOX=20x15x10                  the parcel's size in cm (length x breadth x height)
//   SHIPROCKET_COD=false                     no cash on delivery at the checkout (default: offered, up to
//                                            SHIPPING.codMax, with the courier's COD rate as the delivery charge)
// "Chennai, Coimbatore" -> ['Chennai', 'Coimbatore']; empty or "all" -> null (every pickup address)
function pickupNames(text){
  const names = [...new Set(String(text || '').split(',').map(s => s.trim()).filter(Boolean))];
  return !names.length || (names.length === 1 && names[0].toLowerCase() === 'all') ? null : names;
}

function readShiprocket(get, problems){
  const email = get('SHIPROCKET_EMAIL'), password = get('SHIPROCKET_PASSWORD');
  if (!email && !password) return null;
  if (!email || !password) problems.push('Set both SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD, or neither.');
  const auto = get('SHIPROCKET_AUTO').toLowerCase();
  if (!['', 'true', 'false'].includes(auto)) problems.push('SHIPROCKET_AUTO must be true or false.');
  const dims = (get('SHIPROCKET_BOX') || '20x15x10').toLowerCase().split('x').map(Number);
  if (dims.length !== 3 || dims.some(n => !(n > 0 && n <= 200))) problems.push('SHIPROCKET_BOX looks like 20x15x10 (cm).');
  const cod = get('SHIPROCKET_COD').toLowerCase();
  if (!['', 'true', 'false'].includes(cod)) problems.push('SHIPROCKET_COD must be true or false.');
  const webhookToken = get('SHIPROCKET_WEBHOOK_TOKEN');
  if (webhookToken && webhookToken.length < 16) problems.push('SHIPROCKET_WEBHOOK_TOKEN should be at least 16 characters.');
  return {
    email, password, webhookToken, auto:auto === 'true', cod:cod !== 'false',
    pickups:pickupNames(get('SHIPROCKET_PICKUP_LOCATIONS') || get('SHIPROCKET_PICKUP_LOCATION')),
    box:{ length:dims[0], breadth:dims[1], height:dims[2] }
  };
}

function readTwilio(get, problems){
  const accountSid = get('TWILIO_ACCOUNT_SID'), authToken = get('TWILIO_AUTH_TOKEN'), serviceSid = get('TWILIO_VERIFY_SERVICE_SID');
  if (!accountSid && !authToken && !serviceSid) return null;
  if (!accountSid || !authToken || !serviceSid) problems.push('Set all three of TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_SID, or none.');
  if (accountSid && !TWILIO_ACCOUNT.test(accountSid)) problems.push('TWILIO_ACCOUNT_SID should start with AC followed by 32 letters and numbers.');
  if (serviceSid && !TWILIO_SERVICE.test(serviceSid)) problems.push('TWILIO_VERIFY_SERVICE_SID should start with VA (Twilio Console → Verify → Services).');
  // codes by email too, once the Verify service's email integration is set up in the Twilio Console
  return { accountSid, authToken, serviceSid, email:get('TWILIO_VERIFY_EMAIL') === 'true' };
}

// SMTP for the shop's emails (order confirmed, shipped, cancelled, refunds, returns, support and enquiry replies, and
// alerts to the team). All empty: email is off. Works with Gmail (App Password), Zoho, Brevo, AWS SES, Mailpit, …
// prefix: SMTP_ (the main sender) or CONTACT_SMTP_ (info@tranzlife.in, for the contact form and email codes)
// a sender: "Name <address>", or just the address (it then gets the company's name)
function readFrom(raw, name, problems){
  if (!raw) return '';
  const addr = (raw.match(/<([^>]+)>/)?.[1] || raw).trim().toLowerCase();
  if (!validEmail(addr)) problems.push(`${name} "${raw}" does not contain a valid email address.`);
  return raw.includes('<') ? raw : `TranzLife Biosciences <${addr}>`;
}

function readSmtp(get, problems, prefix = 'SMTP_'){
  const host = get(`${prefix}HOST`), rawPort = get(`${prefix}PORT`), rawSecure = get(`${prefix}SECURE`);
  const user = get(`${prefix}USER`), pass = get(`${prefix}PASS`), rawFrom = get(`${prefix}FROM`);
  if (!host && !rawPort && !rawSecure && !user && !pass && !rawFrom) return null;
  if (!host) problems.push(`Set ${prefix}HOST (for example smtp.gmail.com) to enable SMTP email.`);
  if ((user && !pass) || (!user && pass)) problems.push(`Set both ${prefix}USER and ${prefix}PASS, or neither.`);
  const port = rawPort ? Number(rawPort) : 587;
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push(`${prefix}PORT "${rawPort}" must be a port number between 1 and 65535.`);
  if (rawSecure && !['true', 'false'].includes(rawSecure.toLowerCase())) problems.push(`${prefix}SECURE must be true or false.`);
  const secure = rawSecure ? rawSecure.toLowerCase() === 'true' : port === 465;
  let from = readFrom(rawFrom, `${prefix}FROM`, problems);
  if (!from && user && validEmail(user)){
    from = `TranzLife Biosciences <${user.trim().toLowerCase()}>`;
  } else if (!from){
    problems.push(`Set ${prefix}FROM (for example TranzLife Biosciences <info@tranzlife.in>).`);
  }
  return { host, port, secure, user, pass, from };
}

function readGemini(get){
  const raw = get('GEMINI_API_KEYS') || get('GEMINI_API_KEY');
  const keys = raw.split(',').map(k => k.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
  const model = get('GEMINI_MODEL') || get('MODEL') || 'gemini-2.5-flash';
  const mock = ['1', 'true'].includes(get('GEMINI_MOCK').toLowerCase());
  // daily limits (0 = none): messages for the whole site (caps the Gemini bill), and per visitor
  const whole = n => { const v = Number.parseInt(n, 10); return Number.isFinite(v) && v >= 0 ? v : null; };
  const dailyLimit = whole(get('CHAT_DAILY_LIMIT')) ?? 2000;
  const perVisitorLimit = whole(get('CHAT_VISITOR_DAILY_LIMIT')) ?? 60;
  return { keys, model, mock, dailyLimit, perVisitorLimit };
}

export { loadConfig, loadSettings, ConfigError };
