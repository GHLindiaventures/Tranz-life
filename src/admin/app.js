// The admin panel's start: sign-in, the menu, the pages (by the address after #), and new-order alerts.
// New orders: every 20 seconds the panel asks the server for orders placed since it last asked. A new one shows a
// toast and the "new" button, plays a short sound (unless it is switched off) and, when the tab is in the
// background and desktop alerts are allowed, a desktop notification.
import * as customers from './customers.js';
import * as dashboard from './dashboard.js';
import * as inventory from './inventory.js';
import { api, fill, h, hasToken, icon, inr, loginWithDemo, onSignedOut, setToken, toast } from './lib.js';
import * as orders from './orders.js';
import * as products from './products.js';
import * as team from './team.js';

const $ = id => document.getElementById(id);
const PULSE_MS = 20000;
const NAV = [
  { href: '#/dashboard', label: 'Dashboard', icon: 'M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z' },
  { href: '#/orders', label: 'Orders', icon: 'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0', count: true },
  { href: '#/customers', label: 'Customers', icon: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
  { href: '#/products', label: 'Products', icon: 'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16zM3.3 7 12 12l8.7-5M12 22V12' },
  { href: '#/inventory', label: 'Inventory', icon: 'M3 3h18v4H3zM5 7v14h14V7M10 11h4' },
  { href: '#/team', label: 'Team', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1', owner: true }
];

let admin = null, pulseTimer = 0, since = null, unseen = 0, cleanup = null;

// ---------- pages ----------
const ROUTES = [
  [/^#\/dashboard$/, (page, ctx) => dashboard.render(page, ctx), 'Dashboard'],
  [/^#\/orders$/, (page, ctx) => orders.renderList(page, ctx), 'Orders'],
  [/^#\/orders\/(TL-[\w-]+)$/, (page, ctx, m) => orders.renderDetail(page, { ...ctx, ref: m[1] }), 'Orders'],
  [/^#\/customers$/, (page, ctx) => customers.renderList(page, ctx), 'Customers'],
  [/^#\/customers\/([\w-]+)$/, (page, ctx, m) => customers.renderDetail(page, { ...ctx, id: m[1] }), 'Customers'],
  [/^#\/products$/, (page, ctx) => products.renderList(page, ctx), 'Products'],
  [/^#\/products\/new$/, (page, ctx) => products.renderForm(page, { ...ctx, id: null }), 'Products'],
  [/^#\/products\/([a-z0-9-]+)$/, (page, ctx, m) => products.renderForm(page, { ...ctx, id: m[1] }), 'Products'],
  [/^#\/inventory$/, (page, ctx) => inventory.render(page, ctx), 'Inventory'],
  [/^#\/team$/, (page, ctx) => team.renderTeam(page, ctx), 'Team'],
  [/^#\/account$/, (page, ctx) => team.renderAccount(page, ctx), 'My account']
];

async function route() {
  if (!admin) return;
  const [path, qs] = (location.hash || '#/dashboard').split('?');
  const found = ROUTES.map(([re, run, section]) => ({ m: re.exec(path), run, section })).find(r => r.m);
  if (!found || (path === '#/team' && admin.role !== 'owner')) { location.replace('#/dashboard'); return; }
  cleanup?.(); cleanup = null;
  document.querySelectorAll('#nav a').forEach(a => a.setAttribute('aria-current', a.dataset.section === found.section ? 'page' : 'false'));
  $('crumb').textContent = found.section;
  menu(false);
  if (found.section === 'Orders') clearUnseen();
  // each visit gets its own element, so a slow page that finishes after you moved on draws into nothing
  const page = h('div');
  fill($('view'), page);
  window.scrollTo(0, 0);
  const ctx = { admin, params: new URLSearchParams(qs || ''), go: hash => { location.hash = hash; }, refreshCounts };
  try {
    const result = await found.run(page, ctx, found.m);
    if (typeof result === 'function') cleanup = result;
  } catch (err) { fill(page, h('p', { class: 'problem' }, err.message)); }
}

// ---------- the menu ----------
function buildNav() {
  fill($('nav'), NAV.filter(n => !n.owner || admin.role === 'owner').map(n => h('a', { href: n.href, dataset: { section: n.label } },
    icon(n.icon), h('span', {}, n.label), n.count ? h('span', { class: 'count', id: 'navCount', hidden: true }) : null)));
  $('meName').textContent = admin.name;
  $('meRole').textContent = admin.role;
}

function menu(open) {
  $('shell').classList.toggle('menu-open', open);
  $('scrim').hidden = !open;
}

// orders needing someone: UTRs to check and paid orders to pack
function refreshCounts(counts) {
  if (!counts) { pulse(); return; }
  const todo = (counts.verifying || 0) + (counts.to_pack || 0);
  const el = $('navCount');
  if (el) { el.hidden = !todo; el.textContent = todo; el.title = `${counts.verifying || 0} to verify, ${counts.to_pack || 0} to pack`; }
  document.title = todo ? `(${todo}) TranzLife Admin` : 'TranzLife Admin';
}

// ---------- new-order alerts ----------
let soundOn = true, audio = null;
try { soundOn = localStorage.getItem('tl-admin-sound') !== 'off'; } catch (e) { }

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
  } catch (e) { }
}

function desktopAlert(o) {
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
  const n = new Notification(`New order ${o.ref}`, { body: `${o.name} · ${inr(o.total)}`, tag: o.ref });
  n.onclick = () => { window.focus(); location.hash = `#/orders/${o.ref}`; n.close(); };
}

function announce(fresh) {
  unseen += fresh.length;
  $('newCount').textContent = unseen;
  $('newOrders').hidden = false;
  chime();
  for (const o of fresh.slice(0, 3)) {
    toast(`New order ${o.ref}: ${o.name}, ${inr(o.total)}`, { action: { label: 'View', run: () => { location.hash = `#/orders/${o.ref}`; } }, ms: 10000 });
    desktopAlert(o);
  }
  // the dashboard picks them up straight away (the order list waits for a click, so a search being typed is kept)
  if (location.hash === '#/dashboard') route();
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
  } catch (e) { /* signed out or offline: tried again next time */ }
}

function startPulse() {
  clearInterval(pulseTimer);
  since = null;
  pulse();
  pulseTimer = setInterval(pulse, PULSE_MS);
}

// ---------- signing in and out ----------
function show(signedIn) {
  $('signin').hidden = signedIn;
  $('shell').hidden = !signedIn;
  if (!signedIn) {
    setTimeout(() => {
      const email = $('signinEmail');
      const pass = $('signinPassword');
      if (email && email.value) pass?.focus();
      else email?.focus();
    }, 0);
  }
}

async function enter(me) {
  admin = me;
  buildNav();
  show(true);
  startPulse();
  if (!location.hash || location.hash === '#') location.replace('#/dashboard');
  else route();
}

function signOut(message) {
  admin = null;
  setToken(null);
  clearInterval(pulseTimer);
  cleanup?.(); cleanup = null;
  fill($('view'));
  show(false);
  const err = $('signinError');
  err.hidden = !message; err.textContent = message || '';
}
onSignedOut(message => { if (admin) signOut(message || 'Please sign in again.'); });

$('signinForm').addEventListener('submit', async e => {
  e.preventDefault();
  const button = e.target.querySelector('button[type="submit"]'), err = $('signinError');
  err.hidden = true; button.disabled = true;
  if ($('demoOption')) $('demoOption').hidden = true;
  const email = $('signinEmail').value.trim();
  const remember = $('signinRemember') ? $('signinRemember').checked : true;
  try {
    const r = await api('/login', { email, password: $('signinPassword').value });
    setToken(r.token, remember);
    if (email) {
      try { localStorage.setItem('tl-admin-email', email); } catch (e) { }
    }
    $('signinPassword').value = '';
    await enter(r.admin);
  } catch (ex) {
    err.hidden = false;
    err.textContent = ex.message;
    if ($('demoOption')) $('demoOption').hidden = false;
  }
  finally { button.disabled = false; }
});

$('btnDemoLogin')?.addEventListener('click', async () => {
  const email = $('signinEmail').value.trim() || 'karthi@gmail.com';
  const demo = loginWithDemo(email);
  setToken(demo.token, false);
  $('signinPassword').value = '';
  await enter(demo.admin);
});

$('signOut').addEventListener('click', () => { api('/logout', {}).catch(() => { }); signOut(); });
$('menuOpen').addEventListener('click', () => menu(true));
$('menuClose').addEventListener('click', () => menu(false));
$('scrim').addEventListener('click', () => menu(false));
$('newOrders').addEventListener('click', () => {
  clearUnseen();
  if (location.hash === '#/orders') route(); else location.hash = '#/orders';
});
$('soundToggle').setAttribute('aria-pressed', String(soundOn));
$('soundToggle').addEventListener('click', () => {
  soundOn = !soundOn;
  try { localStorage.setItem('tl-admin-sound', soundOn ? 'on' : 'off'); } catch (e) { }
  $('soundToggle').setAttribute('aria-pressed', String(soundOn));
  toast(soundOn ? 'Sound on for new orders.' : 'Sound off for new orders.');
  if (soundOn) { chime(); if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); }
});
window.addEventListener('hashchange', route);

// start: back in if this tab or device is still signed in (instant access)
(async () => {
  try {
    const savedEmail = localStorage.getItem('tl-admin-email');
    if (savedEmail && $('signinEmail') && !$('signinEmail').value) {
      $('signinEmail').value = savedEmail;
    }
  } catch (e) { }

  if (!hasToken()) return show(false);
  try { await enter((await api('/me')).admin); }
  catch (e) { signOut(); }
})();
