// The dashboard's time ranges, on Indian clocks. India Standard Time is UTC+5:30 all year (no daylight saving), so
// a fixed offset is exact.
//   hour   today, hour by hour (24 bars), compared with yesterday up to the same time
//   day    this month, day by day, compared with last month up to the same day and time
//   month  this year, month by month, compared with last year up to the same date
//   year   the last five years, year by year; the comparison is this year so far against last year to the same date
// Each bar has a key in the same format the database writes with to_char(…, sqlFormat), so the two can be matched.
const IST_MS = 330 * 60e3;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const two = n => String(n).padStart(2, '0');
const hourLabel = h => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

// what a clock in India shows at this instant: { y, m (0–11), d, h }
function istClock(date){
  const t = new Date(date.getTime() + IST_MS);
  return { y:t.getUTCFullYear(), m:t.getUTCMonth(), d:t.getUTCDate(), h:t.getUTCHours() };
}

// the instant a clock in India shows y-m-d h:00 (a month or day past the end rolls over, as in Date.UTC)
const istInstant = (y, m = 0, d = 1, h = 0) => new Date(Date.UTC(y, m, d, h) - IST_MS);

const RANGES = {
  hour:{
    sqlFormat:'YYYY-MM-DD"T"HH24', compareLabel:'vs yesterday',
    start:c => istInstant(c.y, c.m, c.d),
    end:c => istInstant(c.y, c.m, c.d + 1),
    bars:c => Array.from({ length:24 }, (_, h) => ({ key:`${c.y}-${two(c.m + 1)}-${two(c.d)}T${two(h)}`, label:hourLabel(h) })),
    previousStart:c => istInstant(c.y, c.m, c.d - 1)
  },
  day:{
    sqlFormat:'YYYY-MM-DD', compareLabel:'vs last month',
    start:c => istInstant(c.y, c.m, 1),
    end:c => istInstant(c.y, c.m + 1, 1),
    bars:c => {
      const days = new Date(Date.UTC(c.y, c.m + 1, 0)).getUTCDate();
      return Array.from({ length:days }, (_, i) => ({ key:`${c.y}-${two(c.m + 1)}-${two(i + 1)}`, label:`${i + 1} ${MONTHS[c.m]}` }));
    },
    previousStart:c => istInstant(c.y, c.m - 1, 1)
  },
  month:{
    sqlFormat:'YYYY-MM', compareLabel:'vs last year',
    start:c => istInstant(c.y, 0, 1),
    end:c => istInstant(c.y + 1, 0, 1),
    bars:c => MONTHS.map((label, m) => ({ key:`${c.y}-${two(m + 1)}`, label })),
    previousStart:c => istInstant(c.y - 1, 0, 1)
  },
  year:{
    sqlFormat:'YYYY', compareLabel:'this year vs last year',
    start:c => istInstant(c.y - 4, 0, 1),
    end:c => istInstant(c.y + 1, 0, 1),
    bars:c => Array.from({ length:5 }, (_, i) => ({ key:String(c.y - 4 + i), label:String(c.y - 4 + i) })),
    compareStart:c => istInstant(c.y, 0, 1),
    previousStart:c => istInstant(c.y - 1, 0, 1)
  }
};

const RANGE_NAMES = Object.keys(RANGES);

// one range, ready to ask the database about: the chart's span and bars, and the two spans to compare
function period(range, now = new Date()){
  const r = RANGES[range];
  if (!r) return null;
  const c = istClock(now);
  const compareFrom = r.compareStart ? r.compareStart(c) : r.start(c);
  const previousFrom = r.previousStart(c);
  // the same length of time, never running into the current span (31 March compares with all of February)
  const previousTo = new Date(Math.min(previousFrom.getTime() + (now - compareFrom), compareFrom.getTime()));
  return {
    range, sqlFormat:r.sqlFormat, from:r.start(c), to:r.end(c), bars:r.bars(c),
    compare:{ label:r.compareLabel, current:{ from:compareFrom, to:now }, previous:{ from:previousFrom, to:previousTo } }
  };
}

// today on Indian clocks: { from, to }
function today(now = new Date()){
  const c = istClock(now);
  return { from:istInstant(c.y, c.m, c.d), to:istInstant(c.y, c.m, c.d + 1) };
}

// "2026-11-30 14:05" on an Indian clock, for exports ('' for no date)
function istText(date){
  if (!date) return '';
  return new Date(new Date(date).getTime() + IST_MS).toISOString().slice(0, 16).replace('T', ' ');
}

export { period, today, istClock, istInstant, istText, RANGE_NAMES };
