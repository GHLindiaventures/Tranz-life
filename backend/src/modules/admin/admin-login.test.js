// Signing in to the admin panel with the emailed 6-digit code (admin-login-code.js), through the real app on an
// in-memory database with a fake mailer: the password alone gives no token, the code does, and every way of getting
// round the code (wrong, reused, expired, someone else's, no email sender) is refused.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { ConfigError, loadConfig } from '../../config.js';
import { connectDb } from '../../db/index.js';
import { HttpError } from '../../lib/errors.js';
import { migrate } from '../../db/migrate.js';
import * as repo from './admins.repo.js';
import { hashPassword } from './passwords.js';

const OWNER = { email:'owner@test.dev', password:'correct-horse-battery' };
const STAFF = { email:'staff@test.dev', password:'staff-password-123' };

let db, ownerId, staffId;
const servers = [];

// a mailer that remembers what it was asked to send (and can be told to fail)
function fakeMailer({ ready = true, notifyTo = 'team@test.dev' } = {}){
  const m = {
    isReady:ready, host:'smtp.test', port:587, from:'TranzLife <shop@test.dev>', notifyTo, contactTo:notifyTo, siteUrl:'https://tranzlife.in',
    sent:[], failing:false,
    async send(msg){
      if (m.failing) throw new HttpError(503, 'unavailable', 'We could not send the email right now.');
      m.sent.push(msg); return true;
    },
    async notify(msg){ try { return await m.send(msg); } catch { return false; } },
    close(){}
  };
  return m;
}
const codeOf = mailer => /(\d{6})/.exec(mailer.sent.at(-1).subject)[1];

// mode: '' (auto), 'true' or 'false', as in ADMIN_LOGIN_OTP
async function makeApp({ mode = 'true', mailer = fakeMailer(), testMode = false } = {}){
  const logs = [];
  const log = { info:(...a) => logs.push(a.join(' ')), warn(){}, error(){}, log(){} };
  const config = { ...loadConfig({ ADMIN_EMAIL:OWNER.email, ADMIN_PASSWORD:OWNER.password, ADMIN_LOGIN_OTP:mode, OTP_TEST_MODE:testMode ? 'true' : '' }), staticDir:'' };
  const app = createApp({ db, config, mailer, log });
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  servers.push(server);
  const base = `http://127.0.0.1:${server.address().port}/api/admin`;
  const call = async (method, path, body, token) => {
    const res = await fetch(base + path, { method, headers:{ 'Content-Type':'application/json', ...(token ? { Authorization:`Bearer ${token}` } : {}) }, ...(body ? { body:JSON.stringify(body) } : {}) });
    return { status:res.status, body:await res.json().catch(() => ({})) };
  };
  return {
    mailer, logs, call,
    login:creds => call('POST', '/login', creds),
    verify:(challenge, code) => call('POST', '/login/verify', { challenge, code })
  };
}

beforeAll(async () => {
  const quiet = { info(){}, warn(){}, error(){}, log(){} };
  db = await connectDb({ log:quiet });
  await migrate(db, quiet);
  // the first owner is created by their first sign-in (the password step), so make them through the app once, with the code off
  const first = await makeApp({ mode:'false' });
  expect((await first.login(OWNER)).status).toBe(200);
  ownerId = (await repo.findAdminForSignIn(db, OWNER.email)).admin.id;
  staffId = (await repo.insertAdmin(db, { email:STAFF.email, name:'Staff One', role:'staff', passwordHash:await hashPassword(STAFF.password) })).id;
}, 30000);

beforeEach(async () => {
  await db.query('DELETE FROM otp_codes');
  await db.query('DELETE FROM otp_requests');
  await db.query('DELETE FROM admin_sessions');
  await db.query('DELETE FROM activity_log');
  await db.query('DELETE FROM admin_settings');
  await db.query('UPDATE admins SET active = true');
});

afterAll(async () => {
  await Promise.all(servers.map(s => new Promise(resolve => s.close(resolve))));
  await db.close();
});

describe('the emailed code', () => {
  it('is asked for after the right password, and no token is given yet', async () => {
    const t = await makeApp();
    const r = await t.login(OWNER);
    expect(r.status).toBe(200);
    expect(r.body.step).toBe('code');
    expect(r.body.challenge).toMatch(/^\d+\.[a-f0-9]{32}$/);
    expect(r.body.to).toBe('ow***@test.dev');
    expect(r.body.token).toBeUndefined();
    expect(r.body.admin).toBeUndefined();
    // a session was not made, nor a sign-in logged
    expect(await db.one('SELECT count(*) AS n FROM admin_sessions').then(x => Number(x.n))).toBe(0);
    expect(await db.one("SELECT count(*) AS n FROM activity_log WHERE action = 'staff.login'").then(x => Number(x.n))).toBe(0);
  });

  it('is emailed to the account, and never shown in the answer', async () => {
    const t = await makeApp();
    const r = await t.login(OWNER);
    expect(t.mailer.sent).toHaveLength(1);
    expect(t.mailer.sent[0].to).toBe(OWNER.email);
    const code = codeOf(t.mailer);
    expect(code).toMatch(/^\d{6}$/);
    expect(t.mailer.sent[0].text).toContain(code);
    expect(JSON.stringify(r.body)).not.toContain(code);
  });

  it('is not sent when the password is wrong', async () => {
    const t = await makeApp();
    const r = await t.login({ email:OWNER.email, password:'wrong-password-123' });
    expect(r.status).toBe(401);
    expect(t.mailer.sent).toHaveLength(0);
    const unknown = await t.login({ email:'nobody@test.dev', password:OWNER.password });
    expect(unknown.status).toBe(401);
    expect(t.mailer.sent).toHaveLength(0);
  });

  it('gives the token when the code is right, and the token works', async () => {
    const t = await makeApp();
    const { body:step } = await t.login(OWNER);
    const done = await t.verify(step.challenge, codeOf(t.mailer));
    expect(done.status).toBe(200);
    expect(done.body.token).toMatch(/^[a-f0-9]{64}$/);
    expect(done.body.admin).toMatchObject({ email:OWNER.email, role:'owner' });
    expect((await t.call('GET', '/me', null, done.body.token)).body.admin.email).toBe(OWNER.email);
    // the sign-in is logged once the code was right
    expect(await db.one("SELECT count(*) AS n FROM activity_log WHERE action = 'staff.login'").then(x => Number(x.n))).toBe(1);
  });

  it('accepts the code typed with spaces', async () => {
    const t = await makeApp();
    const { body:step } = await t.login(OWNER);
    const code = codeOf(t.mailer);
    expect((await t.verify(step.challenge, `${code.slice(0, 3)} ${code.slice(3)}`)).status).toBe(200);
  });

  it('refuses a wrong code, and the right one still works within 5 tries', async () => {
    const t = await makeApp();
    const { body:step } = await t.login(OWNER);
    const code = codeOf(t.mailer), wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i++){
      const r = await t.verify(step.challenge, wrong);
      expect(r.status).toBe(401);
      expect(r.body.code).toBe('wrong_code');
      expect(r.body.token).toBeUndefined();
    }
    expect((await t.verify(step.challenge, code)).status).toBe(200);
  });

  it('locks after 5 wrong tries, even for the right code', async () => {
    const t = await makeApp();
    const { body:step } = await t.login(OWNER);
    const code = codeOf(t.mailer), wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) expect((await t.verify(step.challenge, wrong)).status).toBe(401);
    expect((await t.verify(step.challenge, code)).status).toBe(429);
    // and it is gone: the password has to be entered again
    expect((await t.verify(step.challenge, code)).status).toBe(410);
  });

  it('works once only', async () => {
    const t = await makeApp();
    const { body:step } = await t.login(OWNER);
    const code = codeOf(t.mailer);
    expect((await t.verify(step.challenge, code)).status).toBe(200);
    expect((await t.verify(step.challenge, code)).status).toBe(410);
  });

  it('expires after 10 minutes', async () => {
    const t = await makeApp();
    const { body:step } = await t.login(OWNER);
    await db.query("UPDATE otp_codes SET expires_at = now() - interval '1 second'");
    const r = await t.verify(step.challenge, codeOf(t.mailer));
    expect(r.status).toBe(410);
    expect(r.body.token).toBeUndefined();
  });

  it('is not accepted for another account, or with a changed challenge', async () => {
    const t = await makeApp();
    const owner = (await t.login(OWNER)).body;
    const ownerCode = codeOf(t.mailer);
    const staff = (await t.login(STAFF)).body;
    const staffCode = codeOf(t.mailer);
    expect(owner.challenge.split('.')[0]).toBe(ownerId);
    expect(staff.challenge.split('.')[0]).toBe(staffId);
    // staff's code on the owner's sign-in
    expect((await t.verify(owner.challenge, staffCode)).status).toBe(401);
    // the owner's account id with the staff member's random part
    expect((await t.verify(`${ownerId}.${staff.challenge.split('.')[1]}`, staffCode)).status).toBe(410);
    // the real pair still works
    expect((await t.verify(owner.challenge, ownerCode)).status).toBe(200);
  });

  it('refuses nonsense challenges and codes', async () => {
    const t = await makeApp();
    const { body:step } = await t.login(OWNER);
    for (const challenge of [undefined, '', 'abc', '1.xyz', `${ownerId}.${'0'.repeat(32)}`, { a:1 }]){
      expect((await t.verify(challenge, '123456')).status).toBe(410);
    }
    for (const code of [undefined, '', '12345', 'abcdef', '1234567']){
      const r = await t.verify(step.challenge, code);
      expect(r.status).toBe(400);
      expect(r.body.field).toBe('code');
    }
    // typing a short code does not use up a try
    expect((await t.verify(step.challenge, codeOf(t.mailer))).status).toBe(200);
  });

  it('can be sent again only after 30 seconds, and the new code replaces the old one', async () => {
    const t = await makeApp();
    const first = (await t.login(OWNER)).body, firstCode = codeOf(t.mailer);
    const tooSoon = await t.login(OWNER);
    expect(tooSoon.status).toBe(429);
    expect(t.mailer.sent).toHaveLength(1);
    await db.query("UPDATE otp_requests SET created_at = created_at - interval '1 minute'");
    const second = (await t.login(OWNER)).body;
    expect(t.mailer.sent).toHaveLength(2);
    expect((await t.verify(first.challenge, firstCode)).status).toBe(410);
    expect((await t.verify(second.challenge, codeOf(t.mailer))).status).toBe(200);
  });

  it('cannot finish the sign-in of an account that was switched off after the password', async () => {
    const t = await makeApp();
    const { body:step } = await t.login(STAFF);
    await db.query('UPDATE admins SET active = false WHERE id = $1', [staffId]);
    const r = await t.verify(step.challenge, codeOf(t.mailer));
    expect(r.status).toBe(401);
    expect(r.body.token).toBeUndefined();
  });

  it('goes to the team inbox for an account whose sign-in is not an email address', async () => {
    await repo.insertAdmin(db, { email:'plain-owner', name:'Plain Owner', role:'owner', passwordHash:await hashPassword('another-long-password-1') });
    try {
      const t = await makeApp({ mailer:fakeMailer({ notifyTo:'team@test.dev' }) });
      const r = await t.login({ email:'plain-owner', password:'another-long-password-1' });
      expect(r.body.step).toBe('code');
      expect(t.mailer.sent[0].to).toBe('team@test.dev');
      const none = await makeApp({ mailer:fakeMailer({ notifyTo:'' }) });
      await db.query('DELETE FROM otp_requests');
      expect((await none.login({ email:'plain-owner', password:'another-long-password-1' })).status).toBe(503);
    } finally { await db.query("DELETE FROM admins WHERE email = 'plain-owner'"); }
  });

  it('is shown as on in System health', async () => {
    const t = await makeApp();
    const { body:step } = await t.login(OWNER);
    const { body:done } = await t.verify(step.challenge, codeOf(t.mailer));
    const system = await t.call('GET', '/system', null, done.token);
    expect(system.body.checks.find(c => c.key === 'adminlogin')).toMatchObject({ on:true, tone:'ok' });
  });
});

describe('the switch on My account', () => {
  const signIn = async (t, who) => {
    const { body:step } = await t.login(who);
    return step.token || (await t.verify(step.challenge, codeOf(t.mailer))).body.token;
  };

  it('starts off; on: the code is asked for; off again: the password alone signs that person in', async () => {
    const t = await makeApp({ mode:'' });
    const token = await signIn(t, OWNER);
    expect(t.mailer.sent).toHaveLength(0);
    expect((await t.call('GET', '/me/login-code', null, token)).body).toEqual({ on:false, canChange:true, canEmail:true });
    expect((await t.call('POST', '/me/login-code', { on:true }, token)).body.on).toBe(true);
    expect((await t.login(OWNER)).body.step).toBe('code');
    expect((await t.call('POST', '/me/login-code', { on:false }, token)).body.on).toBe(false);
    const sent = t.mailer.sent.length;
    expect((await t.login(OWNER)).body.token).toMatch(/^[a-f0-9]{64}$/);
    expect((await t.login({ ...OWNER, password:'wrong-password-123' })).status).toBe(401);
    expect(t.mailer.sent).toHaveLength(sent);
    expect((await t.call('POST', '/me/login-code', { on:true }, token)).body.on).toBe(true);
    await db.query('DELETE FROM otp_requests');
    expect((await t.login(OWNER)).body.step).toBe('code');
    expect(await db.one("SELECT count(*) AS n FROM activity_log WHERE action = 'staff.login_code'").then(x => Number(x.n))).toBe(3);
  });

  it('changes only the account that switched it', async () => {
    const t = await makeApp({ mode:'' });
    const owner = await signIn(t, OWNER);
    await t.call('POST', '/me/login-code', { on:true }, owner);
    const staff = await signIn(t, STAFF);
    expect((await t.call('GET', '/me/login-code', null, staff)).body.on).toBe(false);
    expect((await t.login(STAFF)).body.token).toBeTruthy();
    expect((await t.login(OWNER)).body.step).toBe('code');
    // staff can choose for themselves too, and the owner's own choice stays
    expect((await t.call('POST', '/me/login-code', { on:true }, staff)).body.on).toBe(true);
    await t.call('POST', '/me/login-code', { on:false }, owner);
    expect((await t.login(STAFF)).body.step).toBe('code');
    expect((await t.login(OWNER)).body.token).toBeTruthy();
  });

  it('needs a signed-in person, and takes only true or false', async () => {
    const t = await makeApp({ mode:'' });
    const token = await signIn(t, STAFF);
    expect((await t.call('POST', '/me/login-code', { on:false })).status).toBe(401);
    expect((await t.call('POST', '/me/login-code', { on:'true' }, token)).status).toBe(400);
    expect((await t.call('GET', '/me/login-code', null, token)).body.on).toBe(false);
  });

  it('is locked when ADMIN_LOGIN_OTP is true or false, which wins over it', async () => {
    const t = await makeApp({ mode:'true' });
    const token = await signIn(t, OWNER);
    await db.query("INSERT INTO admin_settings (key, value) VALUES ($1, 'off')", [`login_code:${staffId}`]);
    expect((await t.call('GET', '/me/login-code', null, token)).body).toMatchObject({ on:true, canChange:false });
    expect((await t.call('POST', '/me/login-code', { on:false }, token)).status).toBe(409);
    expect((await t.login(STAFF)).body.step).toBe('code');
  });
});

describe('ADMIN_LOGIN_OTP', () => {
  it('false: the password alone signs in, nothing is emailed', async () => {
    const t = await makeApp({ mode:'false' });
    const r = await t.login(OWNER);
    expect(r.status).toBe(200);
    expect(r.body.token).toMatch(/^[a-f0-9]{64}$/);
    expect(t.mailer.sent).toHaveLength(0);
  });

  it('empty (auto): asked for only when the person turned it on and email is set up', async () => {
    const withMail = await makeApp({ mode:'' });
    expect((await withMail.login(OWNER)).body.token).toBeTruthy();
    await db.query("INSERT INTO admin_settings (key, value) VALUES ($1, 'on')", [`login_code:${ownerId}`]);
    expect((await withMail.login(OWNER)).body.step).toBe('code');
    const noMail = await makeApp({ mode:'', mailer:fakeMailer({ ready:false }) });
    expect((await noMail.login(OWNER)).body.token).toBeTruthy();
  });

  it('true without email: the sign-in fails, it never skips the code', async () => {
    const t = await makeApp({ mode:'true', mailer:fakeMailer({ ready:false }) });
    const r = await t.login(OWNER);
    expect(r.status).toBe(503);
    expect(r.body.token).toBeUndefined();
  });

  it('true when the email cannot be sent: the sign-in fails, never skips the code', async () => {
    const mailer = fakeMailer(); mailer.failing = true;
    const t = await makeApp({ mode:'true', mailer });
    const r = await t.login(OWNER);
    expect(r.status).toBe(503);
    expect(r.body.token).toBeUndefined();
    expect(await db.one('SELECT count(*) AS n FROM admin_sessions').then(x => Number(x.n))).toBe(0);
  });

  it('OTP_TEST_MODE changes nothing: the code is only ever emailed, never in an answer, a page or the log', async () => {
    // with an email sender: the code is in the email only
    const withMail = await makeApp({ mode:'true', mailer:fakeMailer(), testMode:true });
    const r = await withMail.login(OWNER);
    const code = codeOf(withMail.mailer);
    expect(r.body.step).toBe('code');
    expect(r.body).not.toHaveProperty('testCode');
    expect(JSON.stringify(r.body)).not.toContain(code);
    expect(withMail.logs.join('\n')).not.toContain(code);
    // without one: true refuses to sign in, auto skips the step, and either way no code is made or shown
    for (const mode of ['true', '']){
      await db.query('DELETE FROM otp_codes');
      const noMail = await makeApp({ mode, mailer:fakeMailer({ ready:false }), testMode:true });
      const x = await noMail.login(OWNER);
      expect(x.body).not.toHaveProperty('testCode');
      expect(x.body).not.toHaveProperty('challenge');
      expect(noMail.logs.join('\n')).not.toMatch(/\b\d{6}\b/);
      expect(x.status).toBe(mode === 'true' ? 503 : 200);
      expect(await db.one("SELECT count(*) AS n FROM otp_codes WHERE target LIKE 'admin-login:%'").then(y => Number(y.n))).toBe(0);
    }
  });

  it('System health says to set up SMTP when the code is on but email is not', async () => {
    const { body:session } = await (await makeApp({ mode:'false' })).login(OWNER);   // a session to read the page with
    const t = await makeApp({ mode:'true', mailer:fakeMailer({ ready:false }) });
    const check = (await t.call('GET', '/system', null, session.token)).body.checks.find(c => c.key === 'adminlogin');
    expect(check).toMatchObject({ on:true, tone:'bad' });
    expect(check.detail).toMatch(/SMTP/);
  });

  it('only true, false or empty are valid', () => {
    expect(() => loadConfig({ ADMIN_LOGIN_OTP:'maybe' })).toThrow(ConfigError);
    expect(loadConfig({}).adminLoginOtp).toBe('auto');
    expect(loadConfig({ ADMIN_LOGIN_OTP:'TRUE' }).adminLoginOtp).toBe('on');
    expect(loadConfig({ ADMIN_LOGIN_OTP:'false' }).adminLoginOtp).toBe('off');
  });
});
