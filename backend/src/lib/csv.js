// CSV files for the admin panel's exports (they open in Excel and Google Sheets).

// a cell, quoted when it needs to be. A cell starting with = + - @ gets a leading ' so a spreadsheet shows it as text
// instead of running it as a formula (someone could type "=HYPERLINK(…)" as their name at checkout).
function cell(value){
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// columns: [{ title, value:row => … }]; rows: any objects. Starts with a byte-order mark so Excel reads it as UTF-8 (₹).
function toCsv(columns, rows){
  const lines = [columns.map(c => cell(c.title)).join(',')];
  for (const row of rows) lines.push(columns.map(c => cell(c.value(row))).join(','));
  return '﻿' + lines.join('\r\n') + '\r\n';
}

// sends a CSV as a download named like tranzlife-orders-2026-11-30.csv
function sendCsv(res, name, csv){
  const day = new Date(Date.now() + 330 * 60e3).toISOString().slice(0, 10);
  res.set({ 'Content-Type':'text/csv; charset=utf-8', 'Content-Disposition':`attachment; filename="tranzlife-${name}-${day}.csv"` });
  res.send(csv);
}

export { toCsv, sendCsv };
