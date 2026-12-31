// The second step of signing in to the admin panel: after the right email and password, a 6-digit code is emailed to the
// staff member's address and only the code finishes the sign-in. A stolen or guessed password alone is not enough.
//   enabled(admin)              -> is this account asked for the code (see mode and their own switch)
//   setting(admin)              -> { on, canChange, canEmail }   what the switch on their My account page shows
//   setOn(admin, on)            -> the same, after they turned the code on or off for their own account
//   issue(admin, ip)            -> { step:'code', challenge, to, resendIn, expiresMinutes }   emails the code; no token yet
//   verify(challenge, code)     -> the admin's id, once the code is right (the sign-in then continues in admins.service.js)
// mode (ADMIN_LOGIN_OTP): 'on' always asks (and sign-in fails if the email cannot be sent, never skipping the code),
// 'off' never asks, 'auto' asks when an email sender (SMTP) is set up and the person has turned it on for their own
// account with the switch on My account (admin_settings, 'login_code:<admin id>'; off until they do). 'on' and 'off' win over the switch. The code only ever travels by email: it is never in
// an API answer, a page or a log line (there is no test mode for it), so without SMTP 'on' refuses to sign anyone in.
// The challenge is "<admin id>.<random>", given back with the code. Codes are stored hashed in otp_codes (like the
// customers' email codes), last 10 minutes, allow 5 tries, and a new code replaces the old one. Sending is limited like
// every other code (code-limits.js).
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { adminLoginCodeEmail } from '../../lib/email-templates.js';
import { badRequest, conflict, HttpError, unavailable } from '../../lib/errors.js';
import { sameSecret } from '../../lib/http.js';
import { validEmail } from '../../lib/shared.js';
import { checkCodeLimits, recordCodeRequest, RESEND_AFTER_SECONDS } from '../auth/code-limits.js';

const CODE_MINUTES = 10;
const MAX_TRIES = 5;
const CHALLENGE = /^(\d{1,19})\.([a-f0-9]{32})$/;

const maskEmail = email => String(email).replace(/^(.{1,2})[^@]*/, '$1***');

function createAdminLoginCodes({ db, mailer = null, mode = 'auto', makeCode = () => String(randomInt(0, 1e6)).padStart(6, '0'), log = console }){
  const key = (adminId, random) => `admin-login:${adminId}:${random}`;
  // the hash covers which sign-in it is for, so a code only works with the challenge it was sent for
  const hash = (target, code) => createHash('sha256').update(`${target}|${code}`).digest('hex');

  // each account's own switch: off, unless they turned it on
  const settingKey = admin => `login_code:${admin.id}`;
  const switchedOn = async admin => (await db.one('SELECT value FROM admin_settings WHERE key = $1', [settingKey(admin)]))?.value === 'on';
  const enabled = async admin => mode === 'on' || (mode === 'auto' && canEmail() && await switchedOn(admin));
  // can the code be emailed right now (false: SMTP is not set up)
  const canEmail = () => !!mailer?.isReady;

  const setting = async admin => ({ on:await enabled(admin), canChange:mode === 'auto' && canEmail(), canEmail:canEmail() });

  async function setOn(admin, on){
    if (typeof on !== 'boolean') throw badRequest('Choose on or off.');
    if (mode !== 'auto') throw conflict('fixed', `The sign-in code is fixed by ADMIN_LOGIN_OTP=${mode === 'on'} in the server settings. Leave that empty to use this switch.`);
    if (!canEmail()) throw unavailable('Email (SMTP) is not set up, so sign-in codes cannot be sent.');
    await db.query(
      `INSERT INTO admin_settings (key, value) VALUES ($1, $2)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`, [settingKey(admin), on ? 'on' : 'off']);
    return setting(admin);
  }

  // an account whose sign-in is not an email address (the first owner when ADMIN_EMAIL is not set) gets its codes at the team inbox
  const recipient = admin => (validEmail(admin.email) ? admin.email : (mailer?.notifyTo || ''));

  async function issue(admin, ip = ''){
    const to = recipient(admin);
    if (!canEmail()){
      throw unavailable('Email (SMTP) is not set up, so the sign-in code cannot be sent. Set up SMTP in backend/.env, or set ADMIN_LOGIN_OTP=false.');
    }
    if (!to) throw unavailable('This account has no email address to send the sign-in code to. Ask the owner to add one on the Team page.');
    await checkCodeLimits(db, `admin-login:${admin.id}`, ip);

    const random = randomBytes(16).toString('hex'), target = key(admin.id, random), code = makeCode();
    // one code at a time: this one replaces any earlier one, and stale rows are cleared
    await db.query('DELETE FROM otp_codes WHERE target LIKE $1 OR (target LIKE \'admin-login:%\' AND expires_at < now() - interval \'1 day\')', [`admin-login:${admin.id}:%`]);
    await db.query(
      'INSERT INTO otp_codes (target, code_hash, expires_at) VALUES ($1, $2, now() + make_interval(mins => $3))',
      [target, hash(target, code), CODE_MINUTES]);
    await mailer.send(adminLoginCodeEmail({ to, code, name:admin.name, ip, expiresMinutes:CODE_MINUTES }));
    await recordCodeRequest(db, `admin-login:${admin.id}`, ip);
    log.info(`[admin-login] code sent for ${admin.name} (${maskEmail(to)})`);
    return { step:'code', challenge:`${admin.id}.${random}`, to:maskEmail(to), resendIn:RESEND_AFTER_SECONDS, expiresMinutes:CODE_MINUTES };
  }

  async function verify(challenge, codeInput){
    const m = CHALLENGE.exec(String(challenge ?? ''));
    if (!m) throw new HttpError(410, 'expired', 'This sign-in has expired. Enter your password again.');
    const code = String(codeInput ?? '').replace(/\D/g, '');
    if (!/^\d{6}$/.test(code)){
      const err = badRequest('Enter the 6-digit code from the email.'); err.field = 'code';
      throw err;
    }
    const [, adminId, random] = m, target = key(adminId, random);
    const row = await db.one('UPDATE otp_codes SET attempts = attempts + 1 WHERE target = $1 RETURNING code_hash, attempts, expires_at > now() AS live', [target]);
    if (!row || !row.live) throw new HttpError(410, 'expired', 'This code has expired. Enter your password again to get a new one.');
    if (row.attempts > MAX_TRIES){
      await db.query('DELETE FROM otp_codes WHERE target = $1', [target]);
      throw new HttpError(429, 'too_many', 'Too many wrong codes. Enter your password again to get a new code.');
    }
    if (!sameSecret(hash(target, code), row.code_hash)){
      log.warn(`[admin-login] wrong sign-in code for account ${adminId}`);
      const err = new HttpError(401, 'wrong_code', 'That code is not right. Check the email and try again.'); err.field = 'code';
      throw err;
    }
    await db.query('DELETE FROM otp_codes WHERE target = $1', [target]);
    return adminId;
  }

  return { enabled, setting, setOn, canEmail, issue, verify, mode };
}

export { createAdminLoginCodes };
