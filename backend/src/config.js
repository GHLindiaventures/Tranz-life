// The backend's settings, read once from the environment (backend/.env on your computer) and checked.
// Nothing else reads process.env: every part of the backend gets its settings from the object this returns.
import { fileURLToPath } from 'node:url';
import { validEmail, validUpiId } from './lib/shared.js';

const RAZORPAY_KEY = /^rzp_(test|live)_[A-Za-z0-9]+$/;
const TWILIO_ACCOUNT = /^AC[0-9a-fA-F]{32}$/;
const TWILIO_SERVICE = /^VA[0-9a-fA-F]{32}$/;

class ConfigError extends Error {
  constructor(problems){ super(`Please fix backend/.env:\n  - ${problems.join('\n  - ')}`); this.name = 'ConfigError'; }
}

function loadConfig(env = process.env){
  const get = key => String(env[key] ?? '').trim();
  const problems = [];

  const razorpay = readRazorpay(get, problems);
  const twilio = readTwilio(get, problems);
  const smtp = readSmtp(get, problems);
  const upiId = get('MERCHANT_UPI_ID');
  if (upiId && !validUpiId(upiId)) problems.push(`MERCHANT_UPI_ID "${upiId}" does not look like a UPI ID (for example tranzlife@okhdfcbank).`);
  const allowedOrigin = get('ALLOWED_ORIGIN').replace(/\/+$/, '');
  if (allowedOrigin && !/^https?:\/\/[^/]+$/.test(allowedOrigin)) problems.push('ALLOWED_ORIGIN should be just the website address, like https://tranzlife.in');
  const adminEmail = get('ADMIN_EMAIL').toLowerCase();
  if (adminEmail && !validEmail(adminEmail)) problems.push(`ADMIN_EMAIL "${adminEmail}" does not look like an email address.`);
  const adminNotifyEmail = get('ADMIN_NOTIFY_EMAIL').toLowerCase();
  if (adminNotifyEmail && !validEmail(adminNotifyEmail)) problems.push(`ADMIN_NOTIFY_EMAIL "${adminNotifyEmail}" does not look like an email address.`);

  if (problems.length) throw new ConfigError(problems);
  // the team inbox for new order / support / enquiry alerts: ADMIN_NOTIFY_EMAIL, else ADMIN_EMAIL
  if (smtp) smtp.notifyTo = adminNotifyEmail || adminEmail || '';
  // the website address used for links in emails ("Track your order"): SITE_URL, else ALLOWED_ORIGIN, else this server
  if (smtp) smtp.siteUrl = (get('SITE_URL') || allowedOrigin || `http://localhost:${Number(get('PORT')) || 8787}`).replace(/\/+$/, '');
  return {
    port:Number(get('PORT')) || 8787,
    trustProxy:get('TRUST_PROXY') === 'true',
    allowedOrigin,
    databaseUrl:get('DATABASE_URL'),
    localDbDir:get('LOCAL_DB_DIR') || fileURLToPath(new URL('../.data/db', import.meta.url)),
    merchant:{ upiId, name:get('MERCHANT_NAME') || 'TranzLife Biosciences' },
    razorpay,
    twilio,
    smtp,
    otpTestMode:get('OTP_TEST_MODE') === 'true',
    gemini:readGemini(get),
    // the first owner of the admin panel, created at the first sign-in while there are no staff accounts yet
    // (ADMIN_EMAIL empty: they sign in with the password alone, as "owner")
    adminEmail:adminEmail || 'owner',
    adminPassword:get('ADMIN_PASSWORD')
  };
}

// backend/.env (when there is one) under the real environment, which wins, then the checked settings
function loadSettings(){
  try { process.loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url))); }
  catch(err){ if (err.code !== 'ENOENT') throw err; }
  return loadConfig(process.env);
}

function readRazorpay(get, problems){
  const keyId = get('RAZORPAY_KEY_ID'), keySecret = get('RAZORPAY_KEY_SECRET');
  if (!keyId && !keySecret) return null;
  if (!keyId || !keySecret) problems.push('Set both RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or neither.');
  else if (!RAZORPAY_KEY.test(keyId)) problems.push(`RAZORPAY_KEY_ID "${keyId}" does not look like a Razorpay key (rzp_test_… or rzp_live_…).`);
  return { keyId, keySecret, webhookSecret:get('RAZORPAY_WEBHOOK_SECRET') };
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
function readSmtp(get, problems){
  const host = get('SMTP_HOST'), rawPort = get('SMTP_PORT'), rawSecure = get('SMTP_SECURE');
  const user = get('SMTP_USER'), pass = get('SMTP_PASS'), rawFrom = get('SMTP_FROM');
  if (!host && !rawPort && !rawSecure && !user && !pass && !rawFrom) return null;
  if (!host) problems.push('Set SMTP_HOST (for example smtp.gmail.com) to enable SMTP email.');
  if ((user && !pass) || (!user && pass)) problems.push('Set both SMTP_USER and SMTP_PASS, or neither.');
  const port = rawPort ? Number(rawPort) : 587;
  if (!Number.isInteger(port) || port < 1 || port > 65535) problems.push(`SMTP_PORT "${rawPort}" must be a port number between 1 and 65535.`);
  if (rawSecure && !['true', 'false'].includes(rawSecure.toLowerCase())) problems.push('SMTP_SECURE must be true or false.');
  const secure = rawSecure ? rawSecure.toLowerCase() === 'true' : port === 465;
  let from = rawFrom;
  if (from){
    const addr = (from.match(/<([^>]+)>/)?.[1] || from).trim().toLowerCase();
    if (!validEmail(addr)) problems.push(`SMTP_FROM "${from}" does not contain a valid email address.`);
    if (!from.includes('<')) from = `TranzLife Biosciences <${addr}>`;
  } else if (user && validEmail(user)){
    from = `TranzLife Biosciences <${user.trim().toLowerCase()}>`;
  } else {
    problems.push('Set SMTP_FROM (for example TranzLife Biosciences <care@tranzlife.in>).');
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
