// Staff passwords, kept as scrypt hashes (Node's own crypto, so no extra package). A stored hash reads
// scrypt$N$r$p$<salt>$<hash>, so the cost can be raised later without breaking the passwords already saved.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const COST = { N:16384, r:8, p:1 };
const KEY_BYTES = 32;
const MIN_LENGTH = 12, MAX_LENGTH = 200;

async function hashPassword(password){
  const salt = randomBytes(16);
  const key = await scryptAsync(String(password), salt, KEY_BYTES, COST);
  return ['scrypt', COST.N, COST.r, COST.p, salt.toString('base64'), key.toString('base64')].join('$');
}

async function checkPassword(password, stored){
  const [kind, N, r, p, salt, key] = String(stored || '').split('$');
  if (kind !== 'scrypt' || !salt || !key) return false;
  const expected = Buffer.from(key, 'base64');
  const actual = await scryptAsync(String(password), Buffer.from(salt, 'base64'), expected.length, { N:Number(N), r:Number(r), p:Number(p) });
  return timingSafeEqual(actual, expected);
}

// why a new password is not good enough, or null
function passwordProblem(password){
  const length = String(password ?? '').length;
  if (length < MIN_LENGTH) return `Use a password of at least ${MIN_LENGTH} characters.`;
  if (length > MAX_LENGTH) return 'That password is too long.';
  return null;
}

export { hashPassword, checkPassword, passwordProblem };
