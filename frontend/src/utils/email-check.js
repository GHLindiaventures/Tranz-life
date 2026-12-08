// Email checks for the contact form, shared by the website (as the visitor types) and the backend (on every message).
//   emailProblem(email)  -> null, or why the address cannot work (bad format, a throwaway inbox)
//   suggestEmail(email)  -> 'name@gmail.com' for a likely typo such as name@gmial.com, else null
// The backend also asks DNS whether the domain accepts email at all (backend/src/lib/email-domain.js).

// letters, digits and . _ % + - before the @; dot-separated labels after it, ending in a letter-only ending (.in, .com)
const FORMAT = /^[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

// throwaway inboxes: a reply sent there is never read
const DISPOSABLE = new Set([
  'mailinator.com', 'yopmail.com', 'guerrillamail.com', 'guerrillamail.net', 'sharklasers.com', 'grr.la',
  '10minutemail.com', '10minutemail.net', 'temp-mail.org', 'tempmail.com', 'tempmail.net', 'tempmailo.com',
  'tempail.com', 'throwawaymail.com', 'trashmail.com', 'trashmail.de', 'getnada.com', 'nada.email', 'maildrop.cc',
  'dispostable.com', 'fakeinbox.com', 'mailnesia.com', 'emailondeck.com', 'mohmal.com', 'burnermail.io',
  '1secmail.com', '1secmail.net', 'mintemail.com', 'mytemp.email', 'spamgourmet.com', 'getairmail.com',
  'mail.tm', 'tmail.ws', 'tmpmail.org', 'tmpmail.net', 'emailfake.com', 'fakemail.net', 'mailcatch.com'
]);

// the inboxes most visitors use, to spot typos such as gmial.com or gmail.con
const COMMON = [
  'gmail.com', 'yahoo.com', 'yahoo.co.in', 'yahoo.in', 'ymail.com', 'rediffmail.com', 'hotmail.com', 'outlook.com',
  'outlook.in', 'live.com', 'msn.com', 'icloud.com', 'me.com', 'aol.com', 'protonmail.com', 'proton.me',
  'zoho.com', 'zohomail.in', 'zoho.in'
];
// endings that are never real (.co, .cm, .om and .ni are real countries, so they are left alone)
const TLD_TYPOS = { con:'com', cmo:'com', ocm:'com', comm:'com', coom:'com', vom:'com', xom:'com', inn:'in' };

const cleanEmail = s => String(s ?? '').trim().toLowerCase();

function distance(a, b){
  const row = Array.from({ length:b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++){
    let prev = row[0]; row[0] = i;
    for (let j = 1; j <= b.length; j++){
      const keep = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return row[b.length];
}

function emailProblem(input){
  const email = cleanEmail(input);
  if (!email) return 'Please enter your email address.';
  if (email.length > 254 || !FORMAT.test(email)) return 'Please enter a valid email address, like you@company.com.';
  const [local, domain] = email.split('@');
  if (local.length > 64 || local.startsWith('.') || local.endsWith('.') || local.includes('..')) return 'Please enter a valid email address, like you@company.com.';
  if (DISPOSABLE.has(domain)) return 'Please use your own email address. Temporary inboxes cannot receive our reply.';
  return null;
}

function suggestEmail(input){
  const email = cleanEmail(input);
  const at = email.lastIndexOf('@');
  if (at < 1) return null;
  const local = email.slice(0, at), domain = email.slice(at + 1);
  if (!domain || COMMON.includes(domain)) return null;
  // the closest common inbox, when it is one or two letters away (one, for short names like me.com)
  let best = null, bestDistance = Infinity;
  for (const known of COMMON){
    const d = distance(domain, known);
    if (d < bestDistance){ best = known; bestDistance = d; }
  }
  if (best && bestDistance <= (best.length > 8 ? 2 : 1)) return `${local}@${best}`;
  // a mistyped ending on any domain: name@company.con -> name@company.com
  const dot = domain.lastIndexOf('.');
  const tld = dot > 0 ? domain.slice(dot + 1) : '';
  return TLD_TYPOS[tld] ? `${local}@${domain.slice(0, dot)}.${TLD_TYPOS[tld]}` : null;
}

export { cleanEmail, emailProblem, suggestEmail };
