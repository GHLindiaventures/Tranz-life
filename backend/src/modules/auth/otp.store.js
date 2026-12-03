// Shared PostgreSQL store for 6-digit OTP codes (used by both SMTP email OTP and test mode).
// Stores SHA-256 hashes only, 10-minute expiry, maximum 5 wrong guesses before lockout.
import { createHash, randomInt } from 'node:crypto';
import { HttpError } from '../../lib/errors.js';
import { sameSecret } from '../../lib/http.js';

const MAX_TRIES = 5;
const hashCode = code => createHash('sha256').update(code).digest('hex');
const generateCode = () => String(randomInt(0, 1e6)).padStart(6, '0');

async function saveOtpCode(db, target, code){
  await db.query(
    `INSERT INTO otp_codes (target, code_hash, expires_at) VALUES ($1, $2, now() + interval '10 minutes')
     ON CONFLICT (target) DO UPDATE SET code_hash = EXCLUDED.code_hash, attempts = 0, expires_at = EXCLUDED.expires_at`,
    [target, hashCode(code)]);
}

async function verifyOtpCode(db, target, code){
  const row = await db.one('UPDATE otp_codes SET attempts = attempts + 1 WHERE target = $1 RETURNING code_hash, attempts, expires_at > now() AS live', [target]);
  if (!row || !row.live) throw new HttpError(410, 'expired', 'This code has expired. Ask for a new one.');
  if (row.attempts > MAX_TRIES) throw new HttpError(429, 'too_many', 'Too many wrong codes. Ask for a new code.');
  if (!sameSecret(hashCode(code), row.code_hash)) return false;
  await db.query('DELETE FROM otp_codes WHERE target = $1', [target]);
  return true;
}

export { generateCode, saveOtpCode, verifyOtpCode };
