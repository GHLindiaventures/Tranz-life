// Does an email address's domain accept email at all? Asked of DNS before a contact-form message is taken in, so that
// made-up or mistyped addresses (name@gmail.con, name@nosuchcompany12.in) are caught while the visitor is still there.
//   acceptsMail(domain) -> true | false
// false only when DNS answers that the domain does not exist, or that it takes no email (no MX record and no address,
// or a "null MX"). When DNS itself cannot be reached or is slow, the answer is true: a real customer is never turned away
// because of a lookup problem on our side.
import { Resolver } from 'node:dns/promises';

const CACHE_MS = 6 * 3600e3;
const NO_SUCH_DOMAIN = new Set(['ENOTFOUND', 'ENODATA']);

function createDomainChecker({ resolver = new Resolver({ timeout:2500, tries:2 }), log = console } = {}){
  const cache = new Map();

  async function lookup(domain){
    try {
      const mx = await resolver.resolveMx(domain);
      // RFC 7505 "null MX" (a single record pointing at "."): the domain says it takes no email
      return mx.some(r => r.exchange && r.exchange !== '.');
    } catch(err){
      if (!NO_SUCH_DOMAIN.has(err.code)) throw err;
      if (err.code === 'ENOTFOUND') return false;
    }
    // no MX record: mail may still go to the domain's own address (RFC 5321)
    for (const kind of ['resolve4', 'resolve6']){
      try { if ((await resolver[kind](domain)).length) return true; }
      catch(err){ if (!NO_SUCH_DOMAIN.has(err.code)) throw err; }
    }
    return false;
  }

  return async function acceptsMail(domain){
    domain = String(domain ?? '').trim().toLowerCase();
    const hit = cache.get(domain);
    if (hit && hit.until > Date.now()) return hit.ok;
    let ok;
    try { ok = await lookup(domain); }
    catch(err){
      log.warn(`[email] could not check ${domain} (${err.code || err.message}); letting the address through`);
      return true;
    }
    if (cache.size > 2000) cache.clear();
    cache.set(domain, { ok, until:Date.now() + CACHE_MS });
    return ok;
  };
}

export { createDomainChecker };
