// Verifying a customer's contact email: (1) we email a 6-digit code to the address, (2) the customer enters it, and
// only then is the address saved on their account as verified. Order updates go to it afterwards.
//   sendCode(customer, { email }, ip)   -> { to, resendIn, testCode? }   testCode only when OTP_TEST_MODE=true and email
//                                          (SMTP) is off, so the site can be tried out
//   confirm(customer, { email, code })  -> the customer, with the address saved and verified
// Codes are stored hashed in otp_codes, one per customer and address, last 10 minutes and allow 5 tries. Sending is
// limited like login codes (code-limits.js).
import { createHash, randomInt } from 'node:crypto';
import { emailVerifyCodeEmail } from '../../lib/email-templates.js';
import { createDomainChecker } from '../../lib/email-domain.js';
import { badRequest, conflict, HttpError, unavailable } from '../../lib/errors.js';
import { sameSecret } from '../../lib/http.js';
import { cleanEmail, emailProblem } from '../../lib/shared.js';
import { checkCodeLimits, recordCodeRequest, RESEND_AFTER_SECONDS } from '../auth/code-limits.js';
import * as repo from './customers.repo.js';

const CODE_MINUTES = 10;
const MAX_TRIES = 5;

function fieldError(field, message, code = 'invalid'){
  const err = badRequest(message, code); err.field = field;
  return err;
}

function createEmailVerification({ db, mailer = null, testMode = false, acceptsMail = createDomainChecker(), makeCode = () => String(randomInt(0, 1e6)).padStart(6, '0'), log = console }){
  const target = (customer, email) => `email-verify:${customer.id}:${email}`;
  // the hash covers who and which address too, so a code is only good for the address it was sent to
  const hash = (key, code) => createHash('sha256').update(`${key}|${code}`).digest('hex');

  function readEmail(input){
    const email = cleanEmail(input);
    const problem = emailProblem(email);
    if (problem) throw fieldError('email', problem);
    return email;
  }

  async function sendCode(customer, body = {}, ip = ''){
    const email = readEmail(body.email);
    if (email === customer.email && customer.emailVerified) throw conflict('verified', 'This email is already verified on your account.');
    if (!mailer?.isReady && !testMode) throw unavailable('We cannot send email right now, so your email cannot be verified yet. Please try again later.');
    if (!await acceptsMail(email.split('@')[1])) throw fieldError('email', `We cannot send email to ${email}. Please check the address for typos.`);
    await checkCodeLimits(db, `email-verify:${email}`, ip);

    const key = target(customer, email), code = makeCode();
    await db.query("DELETE FROM otp_codes WHERE target LIKE 'email-verify:%' AND expires_at < now() - interval '1 day'");
    await db.query(
      `INSERT INTO otp_codes (target, code_hash, expires_at) VALUES ($1, $2, now() + make_interval(mins => $3))
       ON CONFLICT (target) DO UPDATE SET code_hash = EXCLUDED.code_hash, attempts = 0, expires_at = EXCLUDED.expires_at`,
      [key, hash(key, code), CODE_MINUTES]);
    if (mailer?.isReady) await mailer.send(emailVerifyCodeEmail({ to:email, code, name:customer.name, expiresMinutes:CODE_MINUTES }));
    else log.info(`[auth] test mode: the email verification code for ${email} is ${code}`);
    await recordCodeRequest(db, `email-verify:${email}`, ip);
    return { to:email, resendIn:RESEND_AFTER_SECONDS, ...(mailer?.isReady ? {} : { testCode:code }) };
  }

  async function confirm(customer, body = {}){
    const email = readEmail(body.email), code = String(body.code ?? '').replace(/\D/g, '');
    if (!/^\d{6}$/.test(code)) throw fieldError('code', 'Enter the 6-digit code from the email.');
    const key = target(customer, email);
    const row = await db.one('UPDATE otp_codes SET attempts = attempts + 1 WHERE target = $1 RETURNING code_hash, attempts, expires_at > now() AS live', [key]);
    if (!row || !row.live) throw new HttpError(410, 'expired', 'This code has expired. Ask for a new one.');
    if (row.attempts > MAX_TRIES) throw new HttpError(429, 'too_many', 'Too many wrong codes. Ask for a new code.');
    if (!sameSecret(hash(key, code), row.code_hash)) throw fieldError('code', 'That code is not right. Check the email and try again.', 'wrong_code');
    await db.query('DELETE FROM otp_codes WHERE target = $1', [key]);
    const updated = await repo.setVerifiedEmail(db, customer.id, email);
    log.info(`[auth] customer ${customer.id} verified their email ${email.replace(/^(.{1,2})[^@]*/, '$1***')}`);
    return updated;
  }

  return { sendCode, confirm };
}

export { createEmailVerification };
