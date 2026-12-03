// End-to-end SMTP unit & integration tests (config, mailer, email templates, OTP login, order/support/return/enquiry emails).
import { createServer } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { ConfigError, loadConfig } from '../src/config.js';
import { connectDb } from '../src/db/index.js';
import { migrate } from '../src/db/migrate.js';
import { orderConfirmedEmail } from '../src/lib/email-templates.js';
import { createMailer } from '../src/lib/mailer.js';
import { chooseCodeSender } from '../src/modules/auth/otp.js';
import { createSmtpCodes } from '../src/modules/auth/otp.smtp.js';
import { addBuiltInProducts } from '../src/modules/products/products.service.js';

const silent = { info(){}, warn(){}, error(){} };
const PASSWORD = 'correct horse battery';
const TABLES = 'customers, addresses, customer_sessions, otp_requests, otp_codes, orders, order_items, payments, order_events, admins, admin_sessions, products, product_images, stock_movements, activity_log, enquiries, certificates, return_requests, return_items, order_support, product_reviews';

function makeFakeTransport({ fail = false, verified = true } = {}){
  const sent = [];
  let closed = false;
  return {
    sent,
    isClosed: () => closed,
    factory(){
      return {
        async sendMail(msg){
          if (fail) throw new Error('SMTP connection refused');
          sent.push(msg);
          return { messageId:`msg-${sent.length}` };
        },
        async verify(){
          if (!verified) throw new Error('Invalid login');
          return true;
        },
        close(){ closed = true; }
      };
    }
  };
}

describe('SMTP config validation', () => {
  it('returns null smtp when no SMTP settings are given', () => {
    const cfg = loadConfig({});
    expect(cfg.smtp).toBeNull();
  });

  it('defaults port 587 STARTTLS, port 465 SSL, and wraps SMTP_FROM', () => {
    const c587 = loadConfig({ SMTP_HOST:'smtp.gmail.com', SMTP_USER:'care@tranzlife.in', SMTP_PASS:'secret', ADMIN_EMAIL:'team@tranzlife.in' });
    expect(c587.smtp).toEqual({
      host:'smtp.gmail.com', port:587, secure:false,
      user:'care@tranzlife.in', pass:'secret',
      from:'TranzLife Biosciences <care@tranzlife.in>',
      notifyTo:'team@tranzlife.in', siteUrl:'http://localhost:8787'
    });

    const c465 = loadConfig({
      SMTP_HOST:'smtp.zoho.in', SMTP_PORT:'465', SMTP_USER:'noreply', SMTP_PASS:'pass',
      SMTP_FROM:'hello@tranzlife.in', ADMIN_NOTIFY_EMAIL:'orders@tranzlife.in'
    });
    expect(c465.smtp.secure).toBe(true);
    expect(c465.smtp.port).toBe(465);
    expect(c465.smtp.from).toBe('TranzLife Biosciences <hello@tranzlife.in>');
    expect(c465.smtp.notifyTo).toBe('orders@tranzlife.in');
  });

  it('rejects incomplete SMTP auth, invalid port, or missing host', () => {
    expect(() => loadConfig({ SMTP_HOST:'smtp.gmail.com', SMTP_USER:'u@example.com' })).toThrow(ConfigError);
    expect(() => loadConfig({ SMTP_HOST:'smtp.gmail.com', SMTP_USER:'u@example.com', SMTP_PASS:'p', SMTP_PORT:'abc' })).toThrow(ConfigError);
    expect(() => loadConfig({ SMTP_USER:'u@example.com', SMTP_PASS:'p' })).toThrow(ConfigError);
    expect(() => loadConfig({ SMTP_HOST:'localhost', SMTP_FROM:'not-an-email' })).toThrow(ConfigError);
  });
});

describe('createMailer & templates', () => {
  it('sends emails, reports failures on strict send(), and never throws from notify()', async () => {
    const ok = makeFakeTransport();
    const mailer = createMailer({
      smtp:{ host:'smtp.example.com', port:587, secure:false, user:'u', pass:'p', from:'TranzLife <care@tranzlife.in>', notifyTo:'ops@tranzlife.in' },
      transportFactory:() => ok.factory(),
      log:silent
    });
    expect(mailer.isReady).toBe(true);
    expect(await mailer.verify()).toBe(true);
    expect(await mailer.send({ to:'asha@example.com', subject:'Hello', text:'Hi', html:'<p>Hi</p>' })).toBe(true);
    expect(ok.sent).toHaveLength(1);
    expect(ok.sent[0].from).toBe('TranzLife <care@tranzlife.in>');
    mailer.close();
    expect(ok.isClosed()).toBe(true);

    const bad = makeFakeTransport({ fail:true });
    const badMailer = createMailer({
      smtp:{ host:'smtp.example.com', port:587, secure:false, user:'u', pass:'p', from:'TranzLife <care@tranzlife.in>', notifyTo:'' },
      transportFactory:() => bad.factory(),
      log:silent
    });
    await expect(badMailer.send({ to:'a@b.com', subject:'x', text:'y' })).rejects.toThrow(/could not send the email/i);
    expect(await badMailer.notify({ to:'a@b.com', subject:'x', text:'y' })).toBe(false);
  });

  it('escapes HTML characters in customer names and addresses', () => {
    const mail = orderConfirmedEmail({
      order:{
        ref:'TL-261202-ABCD1234', subtotal:549, shipping:0, total:549,
        items:[{ id:'gummies', name:'Lung Booster', qty:1, price:549, total:549 }],
        customer:{ name:'<script>alert(1)</script>', phone:'9876543210', email:'a@example.com', address:'12 <Road>', city:'Bengaluru', state:'Karnataka', pincode:'560038' }
      }
    });
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).toContain('&lt;script&gt;');
  });
});

describe('SMTP OTP login & transactional email integration', () => {
  let db, server, base, sent, appMailer;

  beforeAll(async () => {
    db = await connectDb();
    await migrate(db, silent);
    const transport = makeFakeTransport();
    sent = transport.sent;
    const config = loadConfig({
      SMTP_HOST:'smtp.example.com',
      SMTP_PORT:'587',
      SMTP_USER:'care@tranzlife.in',
      SMTP_PASS:'secret-pass',
      ADMIN_EMAIL:'ops@tranzlife.in',
      ADMIN_PASSWORD:PASSWORD,
      MERCHANT_UPI_ID:'tranzlife@okhdfcbank'
    });
    appMailer = createMailer({ smtp:config.smtp, transportFactory:() => transport.factory(), log:silent });
    const codes = chooseCodeSender({ config, db, mailer:appMailer, log:silent });
    const app = createApp({ db, config, codes, mailer:appMailer, log:silent });
    server = createServer(app);
    await new Promise(r => server.listen(0, r));
    base = `http://localhost:${server.address().port}`;
  });

  beforeEach(async () => {
    sent.length = 0;
    await db.exec(`TRUNCATE ${TABLES} RESTART IDENTITY CASCADE`);
    await addBuiltInProducts(db);
  });

  afterAll(async () => {
    appMailer?.close();
    await new Promise(r => server.close(r));
    await db?.close();
  });

  const post = (p, body = {}, headers = {}) => fetch(base + p, {
    method:'POST', headers:{ 'Content-Type':'application/json', ...headers }, body:JSON.stringify(body)
  });
  const get = (p, headers = {}) => fetch(base + p, { headers });

  it('reports smtp & email-only login readiness via /api/health and /api/me', async () => {
    const health = await (await get('/api/health')).json();
    expect(health).toMatchObject({ ok:true, login:'smtp', emailLogin:true, smsLogin:false, smtp:true });

    const me = await (await get('/api/me')).json();
    expect(me).toMatchObject({ user:null, login:'smtp', emailLogin:true, smsLogin:false });
  });

  it('sends OTP by SMTP email, verifies code with lockout, and blocks SMS when Twilio is off', async () => {
    // Phone OTP cleanly rejected when only SMTP is configured
    const smsRes = await post('/api/auth/otp', { phone:'9876543210' });
    expect(smsRes.status).toBe(503);

    // Email OTP sends real HTML + text email and returns no testCode
    const otpRes = await post('/api/auth/otp', { email:'Asha@Example.com' });
    expect(otpRes.status).toBe(200);
    const otpJson = await otpRes.json();
    expect(otpJson.kind).toBe('email');
    expect(otpJson.to).toBe('asha@example.com');
    expect(otpJson.testCode).toBeUndefined();
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('asha@example.com');

    const codeMatch = sent[0].text.match(/\b(\d{6})\b/);
    expect(codeMatch).toBeTruthy();
    const code = codeMatch[1];

    // Wrong code is rejected
    const badVerify = await post('/api/auth/verify', { email:'asha@example.com', code:'000000' });
    expect(badVerify.status).toBe(400);

    // Valid code logs in and sets session cookie
    const okVerify = await post('/api/auth/verify', { email:'asha@example.com', code });
    expect(okVerify.status).toBe(200);
    const cookie = okVerify.headers.getSetCookie()[0].split(';')[0];
    const body = await okVerify.json();
    expect(body.isNew).toBe(true);
    expect(body.user.loginEmail).toBe('asha@example.com');

    // Code cannot be reused
    const reuse = await post('/api/auth/verify', { email:'asha@example.com', code });
    expect(reuse.status).toBe(410);

    // Place order & pay -> triggers order confirmation email, then ship/deliver -> triggers updates
    const orderRes = await post('/api/orders', {
      items:[{ id:'liver', qty:1 }],
      customer:{ name:'Asha Rao', phone:'9876543210', email:'asha@example.com', address:'12 MG Road', city:'Bengaluru', state:'Karnataka', pincode:'560038' }
    }, { Cookie:cookie });
    expect(orderRes.status).toBe(201);
    const { ref } = await orderRes.json();
    expect(sent).toHaveLength(1); // unpaid order placement does NOT send "Order Confirmed"

    // Default test card -> triggers Order Confirmed email
    const payRes = await post(`/api/orders/${ref}/test-card`, { number:'4111111111111111', cvv:'123' });
    expect(payRes.status).toBe(200);
    expect(sent).toHaveLength(3);
    expect(sent[1].subject).toContain(`Your TranzLife order #${ref} is confirmed`);
    expect(sent[1].to).toBe('asha@example.com');
    expect(sent[2].to).toBe('ops@tranzlife.in'); // the team alert for the new paid order
    expect(sent[2].subject).toContain(`[New order] #${ref}`);
    sent.splice(2, 1); // (the alert is checked above; the steps below count the customer's emails only)

    // Admin login + ship + support reply
    const adminLogin = await (await post('/api/admin/login', { email:'ops@tranzlife.in', password:PASSWORD })).json();
    const authHdr = { Authorization:`Bearer ${adminLogin.token}` };

    const shipRes = await post(`/api/admin/orders/${ref}/ship`, { courier:'Delhivery', trackingNo:'DLV123456' }, authHdr);
    expect(shipRes.status).toBe(200);
    expect(sent).toHaveLength(3);
    expect(sent[2].subject).toContain(`Order Shipped · #${ref}`);
    expect(sent[2].text).toContain('DLV123456');

    // System health + admin test email
    const sys = await (await get('/api/admin/system', authHdr)).json();
    const smtpCheck = sys.checks.find(c => c.key === 'smtp');
    expect(smtpCheck).toMatchObject({ on:true, tone:'ok' });

    const testMailRes = await post('/api/admin/system/test-email', { to:'verify@tranzlife.in' }, authHdr);
    expect(testMailRes.status).toBe(200);
    expect(sent.at(-1).to).toBe('verify@tranzlife.in');
    expect(sent.at(-1).subject).toContain('SMTP test');

    // Contact form enquiry sends both customer receipt and ops alert
    const enqRes = await post('/api/enquiries', { name:'Vikram', email:'vikram@example.com', topic:'Bulk order', message:'Need 20 bottles.' });
    expect(enqRes.status).toBe(201);
    const lastTwo = sent.slice(-2);
    expect(lastTwo.map(m => m.to)).toEqual(['vikram@example.com', 'ops@tranzlife.in']);
    expect(lastTwo[1].replyTo).toBe('vikram@example.com');

    // Deliver order -> open support ticket (ops alert) + admin reply (customer email)
    expect((await post(`/api/admin/orders/${ref}/delivery`, { step:'delivered' }, authHdr)).status).toBe(200);
    expect(sent.at(-1).subject).toContain(`Order Delivered · #${ref}`);

    const supRes = await post(`/api/me/orders/${ref}/support`, { topic:'damaged_missing', message:'Seal looks loose, please advise.' }, { Cookie:cookie });
    expect(supRes.status).toBe(201);
    const supJson = await supRes.json();
    const ticketRef = supJson.ticket.ticketRef;
    expect(sent.at(-1).to).toBe('ops@tranzlife.in');
    expect(sent.at(-1).subject).toContain(ticketRef);

    expect((await post(`/api/admin/support/${ticketRef}/reply`, { reply:'We will replace it right away.', resolve:true }, authHdr)).status).toBe(200);
    expect(sent.at(-1).to).toBe('asha@example.com');
    expect(sent.at(-1).text).toContain('replace it right away');

    // Replacement request -> requested, approved, replacement shipped, completed
    const retRes = await post(`/api/me/orders/${ref}/returns`, {
      type:'replacement', reason:'damaged', note:'Bottle dented', items:[{ id:'liver', qty:1 }]
    }, { Cookie:cookie });
    expect(retRes.status).toBe(201);
    const reqRef = (await retRes.json()).request.reqRef;
    expect(sent.at(-1).subject).toContain(`Replacement Request Received · ${reqRef}`);

    expect((await post(`/api/admin/returns/${reqRef}/approve`, { adminNote:'Approved' }, authHdr)).status).toBe(200);
    expect(sent.at(-1).subject).toContain(`Replacement Request Approved · ${reqRef}`);

    expect((await post(`/api/admin/returns/${reqRef}/ship`, { courier:'Blue Dart', trackingNo:'BD998877' }, authHdr)).status).toBe(200);
    expect(sent.at(-1).text).toContain('BD998877');

    // Second order -> UTR reject -> self-cancel -> admin refund
    const o2 = await (await post('/api/orders', {
      items:[{ id:'liver', qty:1 }],
      customer:{ name:'Asha Rao', phone:'9876543210', email:'asha@example.com', address:'12 MG Road', city:'Bengaluru', state:'Karnataka', pincode:'560038' }
    }, { Cookie:cookie })).json();
    expect((await post(`/api/orders/${o2.ref}/utr`, { utr:'123456789012' })).status).toBe(200);
    expect((await post(`/api/admin/orders/${o2.ref}/reject`, { reason:'Not found in statement' }, authHdr)).status).toBe(200);
    expect(sent.at(-1).subject).toContain(`Payment check needed for order #${o2.ref}`);

    expect((await post(`/api/orders/${o2.ref}/test-card`, { number:'4111111111111111', cvv:'123' })).status).toBe(200);
    expect((await post(`/api/me/orders/${o2.ref}/cancel`, { reason:'Ordered by mistake' }, { Cookie:cookie })).status).toBe(200);
    expect(sent.at(-1).subject).toContain(`Order cancelled · #${o2.ref}`);
    expect((await post(`/api/admin/orders/${o2.ref}/refund`, { note:'RZP-REF-01' }, authHdr)).status).toBe(200);
    expect(sent.at(-1).subject).toContain(`Refund processed · #${o2.ref}`);
  });

  it('cleanly cleans up or does not save OTP code when SMTP send fails', async () => {
    const failingTransport = makeFakeTransport({ fail:true });
    const badMailer = createMailer({
      smtp:{ host:'smtp.example.com', port:587, secure:false, user:'u', pass:'p', from:'TranzLife <care@tranzlife.in>', notifyTo:'' },
      transportFactory:() => failingTransport.factory(),
      log:silent
    });
    const smtpCodes = createSmtpCodes({ db, mailer:badMailer, makeCode:() => '654321' });
    await expect(smtpCodes.send({ value:'fail@example.com' })).rejects.toThrow();
    const row = await db.one('SELECT * FROM otp_codes WHERE target = $1', ['fail@example.com']);
    expect(row).toBeNull();
  });
});
