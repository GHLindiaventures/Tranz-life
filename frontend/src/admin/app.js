// The admin panel's start: sign-in, the menu, the pages (by the address after #), the search box (Ctrl K), the alerts
// bell, light and dark, and new-order alerts.
// New orders: every 20 seconds the panel asks the server for orders placed since it last asked. A new one shows a
// toast and the "new" button, plays a short sound (unless it is switched off) and, when the tab is in the
// background and desktop alerts are allowed, a desktop notification.
// Alerts: the bell asks the server what needs doing (/alerts) every minute and on every page change.
import * as activity from './activity.js';
import * as analytics from './analytics.js';
import * as compliance from './compliance.js';
import * as customers from './customers.js';
import * as dashboard from './dashboard.js';
import * as enquiries from './enquiries.js';
import * as inventory from './inventory.js';
import {
  api, currentTheme, fill, h, hasToken, icon, initials, inr, num, onSignedOut, PAYMENT, setTheme,
  setToken, shortName, STEP, toast
} from './lib.js';
import * as orders from './orders.js';
import * as payments from './payments.js';
import * as products from './products.js';
import * as returns from './returns.js';
import * as reviews from './reviews.js';
import * as stories from './stories.js';
import * as support from './support.js';
import * as system from './system.js';
import * as team from './team.js';

const $ = id => document.getElementById(id);
const PULSE_MS = 20000, ALERTS_MS = 60000;
const I = {
  home:'M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z',
  orders:'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0',
  returns:'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  support:'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
  payments:'M2 5h20v14H2zM2 10h20M6 15h4',
  products:'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16zM3.3 7 12 12l8.7-5M12 22V12',
  inventory:'M3 3h18v4H3zM5 7v14h14V7M10 11h4',
  licence:'M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5zM9 12l2 2 4-4',
  analytics:'M3 3v18h18M7 15l4-4 3 3 5-6',
  stories:'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5M8 7h8M8 11h6',
  reviews:'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  customers:'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  enquiries:'M4 4h16v12H5.2L4 17.2zM8 9h8M8 12h5',
  team:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
  health:'M22 12h-4l-3 9L9 3l-3 9H2',
  activity:'M12 8v4l3 3M3.05 11a9 9 0 1 1 .5 4M3 4v5h5',
  account:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'
};
// [group title, [[href, label, icon, { count, owner }]]]
const NAV = [
  [null, [['#/dashboard', 'Dashboard', I.home]]],
  ['Sell', [['#/orders', 'Orders', I.orders, { count:'orders' }], ['#/returns', 'Returns', I.returns, { count:'returns' }], ['#/support', 'Support', I.support, { count:'support' }], ['#/payments', 'Payments', I.payments]]],
  ['Catalogue', [['#/products', 'Products', I.products], ['#/inventory', 'Inventory', I.inventory], ['#/stories', 'Stories', I.stories], ['#/compliance', 'Licences & certificates', I.licence, { count:'licences' }]]],
  ['Insights', [['#/analytics', 'Sales analytics', I.analytics], ['#/reviews', 'Reviews', I.reviews]]],
  ['People', [['#/customers', 'Customers', I.customers], ['#/enquiries', 'Enquiries', I.enquiries, { count:'enquiries' }], ['#/team', 'Team', I.team, { owner:true }]]],
  ['Settings', [['#/system', 'System health', I.health], ['#/activity', 'Activity log', I.activity], ['#/account', 'My account', I.account]]]
];
const PAGES = NAV.flatMap(([, links]) => links);

let admin = null, pulseTimer = 0, alertsTimer = 0, since = null, unseen = 0, cleanup = null, lastAlerts = { items:[] };

// ---------- pages ----------
const ROUTES = [
  [/^#\/dashboard$/, (page, ctx) => dashboard.render(page, ctx), 'Dashboard'],
  [/^#\/orders$/, (page, ctx) => orders.renderList(page, ctx), 'Orders'],
  [/^#\/orders\/(TL-[\w-]+)$/, (page, ctx, m) => orders.renderDetail(page, { ...ctx, ref:m[1] }), 'Orders'],
  [/^#\/returns$/, (page, ctx) => returns.render(page, ctx), 'Returns'],
  [/^#\/support$/, (page, ctx) => support.render(page, ctx), 'Support'],
  [/^#\/payments$/, (page, ctx) => payments.render(page, ctx), 'Payments'],
  [/^#\/customers$/, (page, ctx) => customers.renderList(page, ctx), 'Customers'],
  [/^#\/customers\/([\w-]+)$/, (page, ctx, m) => customers.renderDetail(page, { ...ctx, id:m[1] }), 'Customers'],
  [/^#\/products$/, (page, ctx) => products.renderList(page, ctx), 'Products'],
  [/^#\/products\/new$/, (page, ctx) => products.renderForm(page, { ...ctx, id:null }), 'Products'],
  [/^#\/products\/([a-z0-9-]+)$/, (page, ctx, m) => products.renderForm(page, { ...ctx, id:m[1] }), 'Products'],
  [/^#\/stories$/, (page, ctx) => stories.renderList(page, ctx), 'Stories'],
  [/^#\/stories\/new$/, (page, ctx) => stories.renderForm(page, { ...ctx, id:null }), 'Stories'],
  [/^#\/stories\/([a-z0-9-]+)$/, (page, ctx, m) => stories.renderForm(page, { ...ctx, id:m[1] }), 'Stories'],
  [/^#\/inventory$/,(page, ctx) => inventory.render(page, ctx), 'Inventory'],
  [/^#\/compliance$/, (page, ctx) => compliance.render(page, ctx), 'Licences & certificates'],
  [/^#\/analytics$/, (page, ctx) => analytics.render(page, ctx), 'Sales analytics'],
  [/^#\/reviews$/, (page, ctx) => reviews.render(page, ctx), 'Reviews'],
  [/^#\/enquiries$/, (page, ctx) => enquiries.render(page, ctx), 'Enquiries'],
  [/^#\/team$/, (page, ctx) => team.renderTeam(page, ctx), 'Team'],
  [/^#\/system$/, (page, ctx) => system.render(page, ctx), 'System health'],
  [/^#\/activity$/, (page, ctx) => activity.render(page, ctx), 'Activity log'],
  [/^#\/account$/, (page, ctx) => team.renderAccount(page, ctx), 'My account']
];

async function route() {
  if (!admin) return;
  const [path, qs] = (location.hash || '#/dashboard').split('?');
  const found = ROUTES.map(([re, run, section]) => ({ m:re.exec(path), run, section })).find(r => r.m);
  if (!found || (path === '#/team' && admin.role !== 'owner')) { location.replace('#/dashboard'); return; }
  cleanup?.(); cleanup = null;
  document.querySelectorAll('#nav a, #tabbar a').forEach(a => a.setAttribute('aria-current', a.dataset.section === found.section ? 'page' : 'false'));
  document.title = `${found.section} · TranzLife Admin`;
  menu(false); closeAlerts();
  if (found.section === 'Orders') clearUnseen();
  // each visit gets its own element, so a slow page that finishes after you moved on draws into nothing
  const page = h('div', { class:'page' });
  fill($('view'), page);
  window.scrollTo(0, 0);
  const ctx = { admin, params:new URLSearchParams(qs || ''), go:hash => { location.hash = hash; }, refreshCounts, alerts:loadAlerts, onChange:loadAlerts };
  try {
    const result = await found.run(page, ctx, found.m);
    if (typeof result === 'function') cleanup = result;
  } catch(err) { fill(page, h('p', { class:'problem' }, err.message)); }
  loadAlerts();
}

// ---------- the menu ----------
function buildNav() {
  fill($('nav'), NAV.map(([title, links]) => {
    const shown = links.filter(([, , , o = {}]) => !o.owner || admin.role === 'owner');
    return h('div', { class:'nav-group' }, title ? h('span', { class:'nav-title' }, title) : null,
      shown.map(([href, label, path, o = {}]) => h('a', { href, dataset:{ section:label } },
        icon(path), h('span', {}, label), o.count ? h('span', { class:'count', dataset:{ count:o.count }, hidden:true }) : null)));
  }));
  $('meName').textContent = admin.name;
  $('meRole').textContent = admin.role;
  $('meAvatar').textContent = initials(admin.name);
}

function menu(open) {
  $('shell').classList.toggle('menu-open', open);
  $('scrim').hidden = !open;
}

function setCount(name, n, title) {
  document.querySelectorAll(`[data-count="${name}"]`).forEach(el => { el.hidden = !n; el.textContent = n; if (title) el.title = title; });
}

// orders needing someone: paid orders waiting to be packed
function refreshCounts(counts) {
  if (!counts) { pulse(); return; }
  const todo = counts.to_pack || 0;
  setCount('orders', todo, `${todo} to pack`);
  $('tabCount').hidden = !todo; $('tabCount').textContent = todo;
}

// ---------- the alerts bell ----------
async function loadAlerts() {
  if (!admin) return lastAlerts;
  try { lastAlerts = await api('/alerts'); } catch(e) { return lastAlerts; }
  const items = lastAlerts.items || [];
  const total = items.filter(a => a.tone !== 'info').reduce((n, a) => n + a.count, 0) || items.reduce((n, a) => n + a.count, 0);
  $('bellCount').hidden = !total; $('bellCount').textContent = total > 99 ? '99+' : total;
  $('bell').setAttribute('aria-label', `Alerts${total ? `, ${total}` : ''}`);
  const by = key => items.find(a => a.key === key)?.count || 0;
  setCount('returns', by('returns') + by('return_refund'), 'pending returns or return refunds due');
  setCount('support', by('support'), 'open order support tickets');
  setCount('enquiries', by('enquiries'), 'new enquiries');
  setCount('licences', by('expired') + by('expiring'), 'expired or expiring soon');
  if (!$('alerts').hidden) drawAlerts();
  return lastAlerts;
}

function drawAlerts() {
  const items = lastAlerts.items || [];
  fill($('alerts'),
    h('p', { class:'eyebrow pop-title' }, 'Needs your attention'),
    items.length ? items.map(a => h('a', { class:'pop-item', href:a.href, on:{ click:closeAlerts } },
      h('strong', { class:`num tone-${a.tone}` }, num(a.count)), h('span', {}, h('b', {}, a.label), a.detail ? h('small', {}, a.detail) : null), h('span', { 'aria-hidden':'true' }, '→')))
      : h('p', { class:'muted pad' }, '✓ All clear. Nothing waiting.'));
}

function openAlerts() {
  drawAlerts();
  $('alerts').hidden = false;
  $('bell').setAttribute('aria-expanded', 'true');
  loadAlerts();
}
function closeAlerts() {
  $('alerts').hidden = true;
  $('bell').setAttribute('aria-expanded', 'false');
}

// ---------- search (Ctrl K) ----------
let paletteItems = [], active = 0, searchSeq = 0, searchTimer = 0;

function openPalette() {
  if (!admin) return;
  $('palette').hidden = false;
  $('paletteInput').value = '';
  drawPalette('', null);
  $('paletteInput').focus();
}
function closePalette() { $('palette').hidden = true; }

function drawPalette(q, res) {
  const words = q.toLowerCase();
  const pages = PAGES.filter(([, label, , o = {}]) => (!o.owner || admin.role === 'owner') && (!q || label.toLowerCase().includes(words)));
  paletteItems = [
    ...(res?.orders || []).map(o => ({ group:'Orders', title:o.ref, sub:o.name, meta:`${o.status === 'paid' && o.deliveryStep ? STEP[o.deliveryStep] : PAYMENT[o.status]?.label || o.status} · ${inr(o.total)}`, href:`#/orders/${o.ref}`, mono:true })),
    ...(res?.customers || []).map(c => ({ group:'Customers', title:c.name || '(no name yet)', sub:[c.phone && `+91 ${c.phone}`, c.email].filter(Boolean).join(' · '), href:`#/customers/${c.id}` })),
    ...(res?.products || []).map(p => ({ group:'Products', title:shortName(p.name), sub:p.size, meta:p.trackStock ? `${num(p.available)} available` : 'stock not counted', href:`#/products/${p.id}` })),
    ...pages.map(([href, label]) => ({ group:'Go to', title:label, href }))
  ];
  active = Math.min(active, Math.max(0, paletteItems.length - 1));
  let group = null;
  const nothing = q.trim().length >= 2 && res && !res.orders.length && !res.customers.length && !res.products.length;
  fill($('paletteList'),
    nothing ? h('p', { class:'muted pad' }, `No orders, customers or products match “${q}”.`) : null,
    paletteItems.flatMap((it, i) => {
      const head = it.group !== group ? h('p', { class:'eyebrow palette-group' }, it.group) : null;
      group = it.group;
      return [head, h('a', { class:`pop-item ${i === active ? 'on' : ''}`, href:it.href, role:'option', 'aria-selected':String(i === active),
        on:{ mouseenter:() => { active = i; markActive(); }, click:closePalette } },
        h('span', {}, h('b', { class:it.mono ? 'mono' : '' }, it.title), it.sub ? h('small', {}, it.sub) : null), it.meta ? h('em', {}, it.meta) : null)];
    }));
}

function markActive() {
  $('paletteList').querySelectorAll('.pop-item').forEach((el, i) => { el.classList.toggle('on', i === active); el.setAttribute('aria-selected', String(i === active)); });
  $('paletteList').querySelectorAll('.pop-item')[active]?.scrollIntoView({ block:'nearest' });
}

function onPaletteInput() {
  const q = $('paletteInput').value;
  active = 0;
  drawPalette(q, null);
  clearTimeout(searchTimer);
  if (q.trim().length < 2) return;
  const seq = ++searchSeq;
  searchTimer = setTimeout(async () => {
    try { const res = await api(`/search?q=${encodeURIComponent(q.trim())}`); if (seq === searchSeq && !$('palette').hidden) drawPalette(q, res); } catch(e) { }
  }, 180);
}

function onPaletteKey(e) {
  if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
  else if (e.key === 'ArrowDown') { e.preventDefault(); active = Math.min(active + 1, paletteItems.length - 1); markActive(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); active = Math.max(active - 1, 0); markActive(); }
  else if (e.key === 'Enter' && paletteItems[active]) { e.preventDefault(); location.hash = paletteItems[active].href; closePalette(); }
}

// ---------- light and dark ----------
function showTheme(theme) {
  setTheme(theme);
  const dark = theme === 'dark';
  // the button holds a moon and a sun; panel.css shows the one for the theme you would switch to
  $('themeToggle').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  $('themeToggle').title = dark ? 'Light mode' : 'Dark mode';
}

// ---------- new-order alerts ----------
let soundOn = true, audio = null;
try { soundOn = localStorage.getItem('tl-admin-sound') !== 'off'; } catch(e) { }

function chime() {
  if (!soundOn) return;
  try {
    audio ||= new AudioContext();
    const now = audio.currentTime;
    [880, 1320].forEach((freq, i) => {
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.frequency.value = freq; osc.type = 'sine';
      gain.gain.setValueAtTime(0.0001, now + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.2, now + i * 0.18 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.3);
      osc.connect(gain).connect(audio.destination);
      osc.start(now + i * 0.18); osc.stop(now + i * 0.18 + 0.32);
    });
  } catch(e) { }
}

function desktopAlert(o) {
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
  const n = new Notification(`New order ${o.ref}`, { body:`${o.name} · ${inr(o.total)}`, tag:o.ref });
  n.onclick = () => { window.focus(); location.hash = `#/orders/${o.ref}`; n.close(); };
}

function announce(fresh) {
  unseen += fresh.length;
  $('newCount').textContent = unseen;
  $('newOrders').hidden = false;
  chime();
  for (const o of fresh.slice(0, 3)) {
    toast(`New order ${o.ref}: ${o.name}, ${inr(o.total)}`, { action:{ label:'View', run:() => { location.hash = `#/orders/${o.ref}`; } }, ms:10000 });
    desktopAlert(o);
  }
  loadAlerts();
  // the dashboard picks them up straight away (the order list waits for a click, so a search being typed is kept)
  if (location.hash.startsWith('#/dashboard')) route();
}

function clearUnseen() {
  unseen = 0;
  $('newOrders').hidden = true;
}

async function pulse() {
  if (!admin) return;
  try {
    const data = await api(`/orders/pulse${since ? `?since=${encodeURIComponent(since)}` : ''}`);
    const first = since === null;
    since = data?.now || new Date().toISOString();
    if (data?.counts) refreshCounts(data.counts);
    if (!first && data?.orders?.length) announce(data.orders);
  } catch(e) { /* signed out or offline: tried again next time */ }
}

function startTimers() {
  clearInterval(pulseTimer); clearInterval(alertsTimer);
  since = null;
  pulse();
  pulseTimer = setInterval(pulse, PULSE_MS);
  alertsTimer = setInterval(loadAlerts, ALERTS_MS);
}

// ---------- signing in and out ----------
function show(signedIn) {
  $('signin').hidden = signedIn;
  $('shell').hidden = !signedIn;
  if (!signedIn) {
    setTimeout(() => {
      const email = $('signinEmail');
      if (email?.value) $('signinPassword')?.focus(); else email?.focus();
    }, 0);
  }
}

async function enter(me) {
  admin = me;
  buildNav();
  show(true);
  startTimers();
  if (!location.hash || location.hash === '#') location.replace('#/dashboard');
  else route();
}

function signOut(message) {
  admin = null;
  setToken(null);
  clearInterval(pulseTimer); clearInterval(alertsTimer);
  cleanup?.(); cleanup = null;
  fill($('view'));
  closePalette(); closeAlerts();
  show(false);
  showPasswordStep();
  const err = $('signinError');
  err.hidden = !message; err.textContent = message || '';
}
onSignedOut(message => { if (admin) signOut(message || 'Please sign in again.'); });

// Signing in is two steps when the server asks for the emailed code (ADMIN_LOGIN_OTP): the password, then the 6-digit
// code sent to the account's email. The server answers the password with { step:'code', challenge, to, resendIn, … }
// instead of a token; the challenge goes back with the code to /login/verify, which gives the token.
let challenge = null, resendTimer = null;

function showPasswordStep() {
  challenge = null; clearInterval(resendTimer);
  $('signinCreds').hidden = false; $('signinCodeStep').hidden = true;
  $('signinSubmit').textContent = 'Sign in';
  $('signinCode').value = '';
}

function startResendCountdown(seconds) {
  clearInterval(resendTimer);
  const btn = $('signinResend');
  let left = seconds;
  const paint = () => { btn.disabled = left > 0; btn.textContent = left > 0 ? `Resend code in ${left}s` : 'Resend code'; };
  paint();
  resendTimer = setInterval(() => { left -= 1; paint(); if (left <= 0) clearInterval(resendTimer); }, 1000);
}

function showCodeStep(r) {
  challenge = r.challenge;
  $('signinCreds').hidden = true; $('signinCodeStep').hidden = false;
  $('signinSubmit').textContent = 'Verify and sign in';
  $('signinCodeHint').textContent = `We emailed a 6-digit code to ${r.to}. It is valid for ${r.expiresMinutes} minutes. Check your spam folder if it does not arrive.`;
  $('signinCode').value = '';
  startResendCountdown(r.resendIn || 30);
  $('signinCode').focus();
}

async function finishSignIn(r) {
  const email = $('signinEmail').value.trim();
  setToken(r.token, $('signinRemember') ? $('signinRemember').checked : true);
  if (email) { try { localStorage.setItem('tl-admin-email', email); } catch(e) { } }
  $('signinPassword').value = '';
  showPasswordStep();
  await enter(r.admin);
}

$('signinForm').addEventListener('submit', async e => {
  e.preventDefault();
  const button = $('signinSubmit'), err = $('signinError');
  if (button.disabled) return;
  err.hidden = true; button.disabled = true;
  try {
    if (challenge) {
      await finishSignIn(await api('/login/verify', { challenge, code:$('signinCode').value.trim() }));
    } else {
      const r = await api('/login', { email:$('signinEmail').value.trim(), password:$('signinPassword').value });
      if (r.step === 'code') showCodeStep(r); else await finishSignIn(r);
    }
  } catch(ex) {
    err.hidden = false;
    err.textContent = ex.message;
    // this code cannot be used any more (expired, or too many wrong tries): start again from the password
    if (challenge && (ex.status === 410 || ex.status === 429)) showPasswordStep();
    else if (challenge) { $('signinCode').select(); }
  }
  finally { button.disabled = false; }
});

// the code is digits only, and is sent as soon as all six are in
$('signinCode').addEventListener('input', e => {
  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
  if (e.target.value.length === 6) $('signinForm').requestSubmit();
});
$('signinResend').addEventListener('click', async () => {
  const err = $('signinError'), btn = $('signinResend');
  err.hidden = true; btn.disabled = true;
  try { showCodeStep(await api('/login', { email:$('signinEmail').value.trim(), password:$('signinPassword').value })); }
  catch(ex) { err.hidden = false; err.textContent = ex.message; btn.disabled = false; }
});
$('signinBack').addEventListener('click', () => {
  showPasswordStep();
  $('signinError').hidden = true;
  $('signinPassword').focus();
});

$('signOut').addEventListener('click', () => { api('/logout', {}).catch(() => { }); signOut(); });
$('menuOpen').addEventListener('click', () => menu(true));
$('menuClose').addEventListener('click', () => menu(false));
$('scrim').addEventListener('click', () => menu(false));
$('tabMore').addEventListener('click', () => menu(true));
$('tabAlerts').addEventListener('click', e => { e.stopPropagation(); openAlerts(); });
$('newOrders').addEventListener('click', () => {
  clearUnseen();
  if (location.hash === '#/orders') route(); else location.hash = '#/orders';
});
$('soundToggle').setAttribute('aria-pressed', String(soundOn));
$('soundToggle').addEventListener('click', () => {
  soundOn = !soundOn;
  try { localStorage.setItem('tl-admin-sound', soundOn ? 'on' : 'off'); } catch(e) { }
  $('soundToggle').setAttribute('aria-pressed', String(soundOn));
  toast(soundOn ? 'Sound on for new orders.' : 'Sound off for new orders.');
  if (soundOn) { chime(); if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); }
});
$('themeToggle').addEventListener('click', () => showTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
$('bell').addEventListener('click', e => { e.stopPropagation(); if ($('alerts').hidden) openAlerts(); else closeAlerts(); });
document.addEventListener('click', e => { if (!$('alerts').hidden && !e.target.closest('#alerts')) closeAlerts(); });
$('searchOpen').addEventListener('click', openPalette);
$('paletteInput').addEventListener('input', onPaletteInput);
$('paletteInput').addEventListener('keydown', onPaletteKey);
$('palette').addEventListener('click', e => { if (e.target.dataset.close) closePalette(); });
document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); }
  else if (e.key === '/' && admin && $('palette').hidden && !/input|textarea|select/i.test(document.activeElement?.tagName || '') && !document.querySelector('dialog[open]')) { e.preventDefault(); openPalette(); }
  else if (e.key === 'Escape') closeAlerts();
});
window.addEventListener('hashchange', route);

// start: the theme, then back in if this tab or device is still signed in
showTheme(currentTheme());
(async () => {
  try {
    const savedEmail = localStorage.getItem('tl-admin-email');
    if (savedEmail && !$('signinEmail').value) $('signinEmail').value = savedEmail;
  } catch(e) { }
  if (!hasToken()) return show(false);
  try { await enter((await api('/me')).admin); }
  catch(e) { signOut(); }
})();
