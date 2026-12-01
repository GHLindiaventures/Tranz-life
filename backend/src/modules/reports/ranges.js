// The date ranges of the dashboard and analytics pages, on Indian clocks, each compared with the period of the same
// length just before it:
//   today    since midnight, hour by hour                  vs yesterday up to the same time
//   7d, 30d, 90d   the last 7 / 30 / 90 days, day by day     vs the 7 / 30 / 90 days before
//   month    since the 1st of this month, day by day       vs the same days of last month
//   365d     the last 12 months, month by month           vs the 12 months before
//   custom   from one day to another (YYYY-MM-DD), by day (by month when longer than 92 days)
// Each bucket has a key in the format the database writes with to_char(…, sqlFormat), so the two can be matched.
import { istClock, istInstant } from './periods.js';

const RANGE_KEYS = ['today', '7d', '30d', '90d', 'month', '365d', 'custom'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY_MS = 864e5;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const FORMAT = { hour:'YYYY-MM-DD"T"HH24', day:'YYYY-MM-DD', month:'YYYY-MM' };

const two = n => String(n).padStart(2, '0');
const hourLabel = h => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

// `count` buckets of one unit, starting at the IST clock `c`
function buckets(c, unit, count){
  return Array.from({ length:count }, (_, i) => {
    if (unit === 'hour') {
      const t = istClock(istInstant(c.y, c.m, c.d, i));
      return { key:`${t.y}-${two(t.m + 1)}-${two(t.d)}T${two(t.h)}`, label:hourLabel(t.h) };
    }
    if (unit === 'day') {
      const t = istClock(istInstant(c.y, c.m, c.d + i));
      return { key:`${t.y}-${two(t.m + 1)}-${two(t.d)}`, label:`${t.d} ${MONTHS[t.m]}` };
    }
    const t = istClock(istInstant(c.y, c.m + i, 1));
    return { key:`${t.y}-${two(t.m + 1)}`, label:`${MONTHS[t.m]} ${String(t.y).slice(2)}` };
  });
}

const dayParts = s => { const [y, m, d] = s.split('-').map(Number); return { y, m:m - 1, d }; };

// { range, unit, sqlFormat, from, to, prevFrom, prevTo, buckets, prevBuckets } — or null for a range it does not know
function rangeSpan(range = '30d', now = new Date(), custom = {}){
  if (!RANGE_KEYS.includes(range)) return null;
  const c = istClock(now);
  let unit = 'day', start, end = now, count, prevStart;

  if (range === 'today') {
    unit = 'hour'; count = 24;
    start = istInstant(c.y, c.m, c.d);
    prevStart = istInstant(c.y, c.m, c.d - 1);
  } else if (range === 'month') {
    count = c.d;
    start = istInstant(c.y, c.m, 1);
    prevStart = istInstant(c.y, c.m - 1, 1);
  } else if (range === '365d') {
    unit = 'month'; count = 12;
    start = istInstant(c.y, c.m - 11, 1);
    prevStart = istInstant(c.y - 1, c.m - 11, 1);
  } else if (range === 'custom') {
    if (!DAY.test(custom.from || '') || !DAY.test(custom.to || '') || custom.from > custom.to) return null;
    const f = dayParts(custom.from), t = dayParts(custom.to);
    start = istInstant(f.y, f.m, f.d);
    end = new Date(Math.min(istInstant(t.y, t.m, t.d + 1).getTime(), now.getTime()));
    if (end <= start) return null;
    const days = Math.ceil((istInstant(t.y, t.m, t.d + 1) - start) / DAY_MS);
    if (days > 92) { unit = 'month'; count = (t.y - f.y) * 12 + t.m - f.m + 1; start = istInstant(f.y, f.m, 1); }
    else count = days;
    prevStart = new Date(start.getTime() - (end - start));
  } else {
    count = Number.parseInt(range, 10);
    start = istInstant(c.y, c.m, c.d - (count - 1));
    prevStart = istInstant(c.y, c.m, c.d - (2 * count - 1));
  }

  // the previous period: as long as this one, never running into it
  const prevEnd = new Date(Math.min(prevStart.getTime() + (end - start), start.getTime()));
  return {
    range, unit, sqlFormat:FORMAT[unit], from:start, to:end, prevFrom:prevStart, prevTo:prevEnd,
    buckets:buckets(istClock(start), unit, count), prevBuckets:buckets(istClock(prevStart), unit, count)
  };
}

export { rangeSpan, RANGE_KEYS };
