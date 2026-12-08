// Limits on one-time codes (login codes, email verification codes): each one is an SMS or email we send, so there are
// 30 seconds between codes for one number or address, and hourly caps per number or address and per visitor.
// Requests are counted in the otp_requests table.
import { tooMany } from '../../lib/errors.js';

const RESEND_AFTER_SECONDS = 30;
const MAX_CODES_PER_TARGET_PER_HOUR = 5;
const MAX_CODES_PER_VISITOR_PER_HOUR = 20;

// throws a 429 when another code for this target (a number or address) may not be sent yet
async function checkCodeLimits(db, target, ip){
  const r = await db.one(
    `SELECT count(*) FILTER (WHERE target = $1) AS for_target,
            count(*) FILTER (WHERE ip = $2) AS for_visitor,
            extract(epoch FROM now() - max(created_at) FILTER (WHERE target = $1)) AS seconds_since_last
     FROM otp_requests WHERE created_at > now() - interval '1 hour' AND (target = $1 OR ip = $2)`, [target, ip]);
  const wait = Math.ceil(RESEND_AFTER_SECONDS - Number(r.seconds_since_last ?? Infinity));
  if (wait > 0) throw tooMany(`Please wait ${wait} seconds before asking for another code.`);
  if (Number(r.for_target) >= MAX_CODES_PER_TARGET_PER_HOUR || Number(r.for_visitor) >= MAX_CODES_PER_VISITOR_PER_HOUR){
    throw tooMany('Too many codes asked for. Please try again in an hour.');
  }
}

// counts a code that was sent (and forgets requests older than a day)
async function recordCodeRequest(db, target, ip){
  await db.query("DELETE FROM otp_requests WHERE created_at < now() - interval '1 day'");
  await db.query('INSERT INTO otp_requests (target, ip) VALUES ($1, $2)', [target, ip]);
}

export { checkCodeLimits, recordCodeRequest, RESEND_AFTER_SECONDS };
