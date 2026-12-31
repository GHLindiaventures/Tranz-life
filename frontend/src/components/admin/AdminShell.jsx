'use client';
import Link from 'next/link';
import AdminLink from './AdminLink.jsx';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { adminGo, adminRouteFromOldHash, adminRouteNow, setAdminRouter } from '../../features/admin/routes.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  api,
  currentTheme,
  hasToken,
  initials,
  inr,
  num,
  onSignedOut,
  PAYMENT,
  setTheme,
  setToken,
  shortName,
  STEP,
  toast
} from '../../features/admin/lib.js';
import { AdminFormDialog, AdminIcon, AdminToastHost } from './AdminUi.jsx';
import ActivityView from './views/ActivityView.jsx';
import AnalyticsView from './views/AnalyticsView.jsx';
import ComplianceView from './views/ComplianceView.jsx';
import { CustomerDetailView, CustomersListView } from './views/CustomersViews.jsx';
import DashboardView from './views/DashboardView.jsx';
import EnquiriesView from './views/EnquiriesView.jsx';
import NotificationsView from './views/NotificationsView.jsx';
import InventoryView from './views/InventoryView.jsx';
import { OrderDetailView, OrdersListView } from './views/OrdersViews.jsx';
import ShipmentsView from './views/ShipmentsView.jsx';
import PaymentsView from './views/PaymentsView.jsx';
import { ProductFormView, ProductsListView } from './views/ProductsViews.jsx';
import ReturnsView from './views/ReturnsView.jsx';
import ReviewsView from './views/ReviewsView.jsx';
import { StoriesListView, StoryFormView } from './views/StoriesViews.jsx';
import SupportView from './views/SupportView.jsx';
import SystemView from './views/SystemView.jsx';
import { AdminAccountView, TeamView } from './views/TeamViews.jsx';

const PULSE_MS = 20000;
const ALERTS_MS = 60000;

const I = {
  home: 'M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z',
  bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0',
  orders: 'M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4zM3 6h18M16 10a4 4 0 0 1-8 0',
  returns: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
  shipments: 'M1 3h15v13H1zM16 8h4l3 3v5h-7zM5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM18.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  support:
    'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z',
  payments: 'M2 5h20v14H2zM2 10h20M6 15h4',
  products:
    'M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16zM3.3 7 12 12l8.7-5M12 22V12',
  inventory: 'M3 3h18v4H3zM5 7v14h14V7M10 11h4',
  licence: 'M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5zM9 12l2 2 4-4',
  analytics: 'M3 3v18h18M7 15l4-4 3 3 5-6',
  stories:
    'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5M8 7h8M8 11h6',
  reviews: 'M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z',
  customers:
    'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75',
  enquiries: 'M4 4h16v12H5.2L4 17.2zM8 9h8M8 12h5',
  team: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1',
  health: 'M22 12h-4l-3 9L9 3l-3 9H2',
  activity: 'M12 8v4l3 3M3.05 11a9 9 0 1 1 .5 4M3 4v5h5',
  account: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  settings: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6'
};

const NAV = [
  [
    null,
    [
      ['#/dashboard', 'Dashboard', I.home]
    ]
  ],
  [
    'Sell',
    [
      ['#/orders', 'Orders', I.orders, { count: 'orders' }],
      ['#/shipments', 'Shipments', I.shipments, { count: 'shipments' }],
      ['#/returns', 'Returns', I.returns, { count: 'returns' }],
      ['#/support', 'Support', I.support, { count: 'support' }],
      ['#/payments', 'Payments', I.payments],
      ['#/notifications', 'Notifications', I.bell, { count: 'notifications' }]
    ]
  ],
  [
    'Catalogue',
    [
      ['#/products', 'Products', I.products],
      ['#/inventory', 'Inventory', I.inventory],
      ['#/stories', 'Stories', I.stories],
      ['#/compliance', 'Licences & certificates', I.licence, { count: 'licences' }]
    ]
  ],
  [
    'Insights',
    [
      ['#/analytics', 'Sales analytics', I.analytics],
      ['#/reviews', 'Reviews', I.reviews]
    ]
  ],
  [
    'People',
    [
      ['#/customers', 'Customers', I.customers],
      ['#/enquiries', 'Enquiries', I.enquiries, { count: 'enquiries' }],
      ['#/team', 'Team', I.team, { owner: true }]
    ]
  ],
  [
    'Settings',
    [
      ['#/system', 'System health', I.health],
      ['#/activity', 'Activity log', I.activity],
      ['#/account', 'My account', I.account]
    ]
  ]
];

// the Notifications page shows each one with the icon of the page it opens
const NOTIFICATION_ICONS = { order: I.orders, return: I.returns, support: I.support, enquiry: I.enquiries, review: I.reviews };
const NOTIFICATIONS_SEEN = 'tl-admin-notifications-seen';   // when this browser last opened the Notifications page

const PAGES = NAV.flatMap(([, links]) => links);

// Phones and tablets show the same menu as tabs: one tab per group along the bottom of the screen, and that group's
// pages as a second row of tabs under the top bar. [group title in NAV, the tab's label, its icon]
const TAB_GROUPS = [
  [null, 'Home', I.home],
  ['Sell', 'Sell', I.orders],
  ['Catalogue', 'Catalogue', I.products],
  ['Insights', 'Insights', I.analytics],
  ['People', 'People', I.customers],
  ['Settings', 'Settings', I.settings]
];

const ROUTE_DEFS = [
  [/^#\/dashboard$/, 'dashboard', 'Dashboard'],
  [/^#\/notifications$/, 'notifications', 'Notifications'],
  [/^#\/orders$/, 'orders_list', 'Orders'],
  [/^#\/orders\/(TL-[\w-]+)$/, 'order_detail', 'Orders'],
  [/^#\/shipments$/, 'shipments', 'Shipments'],
  [/^#\/returns$/, 'returns', 'Returns'],
  [/^#\/support$/, 'support', 'Support'],
  [/^#\/payments$/, 'payments', 'Payments'],
  [/^#\/customers$/, 'customers_list', 'Customers'],
  [/^#\/customers\/([\w-]+)$/, 'customer_detail', 'Customers'],
  [/^#\/products$/, 'products_list', 'Products'],
  [/^#\/products\/new$/, 'product_new', 'Products'],
  [/^#\/products\/([a-z0-9-]+)$/, 'product_edit', 'Products'],
  [/^#\/stories$/, 'stories_list', 'Stories'],
  [/^#\/stories\/new$/, 'story_new', 'Stories'],
  [/^#\/stories\/([a-z0-9-]+)$/, 'story_edit', 'Stories'],
  [/^#\/inventory$/, 'inventory', 'Inventory'],
  [/^#\/compliance$/, 'compliance', 'Licences & certificates'],
  [/^#\/analytics$/, 'analytics', 'Sales analytics'],
  [/^#\/reviews$/, 'reviews', 'Reviews'],
  [/^#\/enquiries$/, 'enquiries', 'Enquiries'],
  [/^#\/team$/, 'team', 'Team'],
  [/^#\/system$/, 'system', 'System health'],
  [/^#\/activity$/, 'activity', 'Activity log'],
  [/^#\/account$/, 'account', 'My account']
];

function parseAdminHash(role) {
  if (typeof window === 'undefined') {
    return { key: 'dashboard', section: 'Dashboard', match: null, params: new URLSearchParams(), rawPath: '#/dashboard' };
  }
  const rawHash = adminRouteNow() || '#/dashboard';
  const [path, qs] = rawHash.split('?');
  for (const [re, key, section] of ROUTE_DEFS) {
    const m = re.exec(path);
    if (m) {
      if (path === '#/team' && role && role !== 'owner') {
        adminGo('#/dashboard', { replace: true });
        return { key: 'dashboard', section: 'Dashboard', match: null, params: new URLSearchParams(), rawPath: '#/dashboard' };
      }
      return { key, section, match: m, params: new URLSearchParams(qs || ''), rawPath: path };
    }
  }
  adminGo('#/dashboard', { replace: true });
  return { key: 'dashboard', section: 'Dashboard', match: null, params: new URLSearchParams(), rawPath: '#/dashboard' };
}

export default function AdminShell() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const placeId = searchParams.get('ref') || searchParams.get('id') || '';
  useEffect(() => {
    setAdminRouter(router);
  }, [router]);

  const [admin, setAdmin] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [signinError, setSigninError] = useState('');
  const [signingIn, setSigningIn] = useState(false);
  // Signing in is two steps when the server asks for the emailed code (ADMIN_LOGIN_OTP): the password, then the 6-digit
  // code sent to the account's email. The server answers the password with { step:'code', challenge, to, resendIn, … }
  // instead of a token; the challenge goes back with the code to /login/verify, which gives the token.
  const [codeStep, setCodeStep] = useState(null);   // { challenge, to, expiresMinutes } while the code step shows
  const [codeInput, setCodeInput] = useState('');
  const [resendLeft, setResendLeft] = useState(0);

  // start like the server-rendered page; enter() switches to the #/section in the address bar after sign-in
  const [routeInfo, setRouteInfo] = useState({ key: 'dashboard', section: 'Dashboard', match: null, params: new URLSearchParams(), rawPath: '#/dashboard' });
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [lastAlerts, setLastAlerts] = useState({ items: [] });
  const [counts, setCounts] = useState({ to_pack: 0, returns: 0, support: 0, enquiries: 0, licences: 0, notifications: 0 });
  const [unseen, setUnseen] = useState(0);
  const [theme, setThemeState] = useState('light');
  const [soundOn, setSoundOn] = useState(true);
  const [dashboardReloadKey, setDashboardReloadKey] = useState(0);
  const [ordersReloadKey, setOrdersReloadKey] = useState(0);
  const [notifReloadKey, setNotifReloadKey] = useState(0);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [paletteRes, setPaletteRes] = useState(null);
  const [paletteActive, setPaletteActive] = useState(0);

  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const codeRef = useRef(null);
  const bellRef = useRef(null);
  const alertsRef = useRef(null);
  const paletteInputRef = useRef(null);
  const paletteListRef = useRef(null);
  const subtabsRef = useRef(null);
  const lastInGroupRef = useRef({});   // the page last open in each bottom tab, so the tab goes back to it
  const audioRef = useRef(null);
  const sinceRef = useRef(null);
  const pulseTimerRef = useRef(0);
  const alertsTimerRef = useRef(0);
  const searchTimerRef = useRef(0);
  const searchSeqRef = useRef(0);
  const soundOnRef = useRef(soundOn);
  const adminRef = useRef(admin);
  const lastAlertsRef = useRef(lastAlerts);
  const paletteOpenRef = useRef(paletteOpen);
  const routeInfoRef = useRef(routeInfo);
  soundOnRef.current = soundOn;
  adminRef.current = admin;
  lastAlertsRef.current = lastAlerts;
  paletteOpenRef.current = paletteOpen;
  routeInfoRef.current = routeInfo;

  const chime = useCallback(() => {
    if (!soundOnRef.current) return;
    try {
      audioRef.current ||= new AudioContext();
      const now = audioRef.current.currentTime;
      [880, 1320].forEach((freq, i) => {
        const osc = audioRef.current.createOscillator();
        const gain = audioRef.current.createGain();
        osc.frequency.value = freq;
        osc.type = 'sine';
        gain.gain.setValueAtTime(0.0001, now + i * 0.18);
        gain.gain.exponentialRampToValueAtTime(0.2, now + i * 0.18 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.3);
        osc.connect(gain).connect(audioRef.current.destination);
        osc.start(now + i * 0.18);
        osc.stop(now + i * 0.18 + 0.32);
      });
    } catch {}
  }, []);

  const refreshCounts = useCallback((c) => {
    if (!c) return;
    // the Orders list and the pulse send every count; the Shipments page sends only its own
    setCounts((prev) => ({
      ...prev,
      ...(c.to_pack != null ? { to_pack: c.to_pack } : {}),
      ...(c.ready_to_ship != null ? { ready_to_ship: c.ready_to_ship } : {})
    }));
  }, []);

  // how many notifications came in since this browser last opened the page (kept per browser, like the sound setting)
  const loadNotificationCount = useCallback(async () => {
    try {
      const seen = localStorage.getItem(NOTIFICATIONS_SEEN);
      const { count, now } = await api(`/notifications/count${seen ? `?since=${encodeURIComponent(seen)}` : ''}`);
      if (!seen) localStorage.setItem(NOTIFICATIONS_SEEN, now);
      // opened while this was on its way: that count is out of date
      if (seen && localStorage.getItem(NOTIFICATIONS_SEEN) !== seen) return;
      setCounts((prev) => ({ ...prev, notifications: count }));
      if (count && routeInfoRef.current.key === 'notifications') setNotifReloadKey((k) => k + 1);
    } catch {}
  }, []);

  const onNotificationsSeen = useCallback((now) => {
    try {
      localStorage.setItem(NOTIFICATIONS_SEEN, now);
    } catch {}
    setCounts((prev) => ({ ...prev, notifications: 0 }));
  }, []);

  const loadAlerts = useCallback(async () => {
    if (!adminRef.current) return lastAlertsRef.current;
    loadNotificationCount();
    try {
      const next = await api('/alerts');
      lastAlertsRef.current = next;
      setLastAlerts(next);
      const items = next.items || [];
      const by = (k) => items.find((a) => a.key === k)?.count || 0;
      setCounts((prev) => ({
        ...prev,
        returns: by('returns') + by('return_refund'),
        support: by('support'),
        enquiries: by('enquiries'),
        licences: by('expired') + by('expiring')
      }));
      return next;
    } catch {
      return lastAlertsRef.current;
    }
  }, [loadNotificationCount]);

  const pulse = useCallback(async () => {
    if (!adminRef.current) return;
    try {
      const data = await api(`/orders/pulse${sinceRef.current ? `?since=${encodeURIComponent(sinceRef.current)}` : ''}`);
      const first = sinceRef.current === null;
      sinceRef.current = data?.now || new Date().toISOString();
      if (data?.counts) refreshCounts(data.counts);
      if (!first && data?.orders?.length) {
        setUnseen((n) => n + data.orders.length);
        chime();
        for (const o of data.orders.slice(0, 3)) {
          toast(`New order ${o.ref}: ${o.name}, ${inr(o.total)}`, {
            action: {
              label: 'View',
              run: () => {
                adminGo(`#/orders/${o.ref}`);
              }
            },
            ms: 10000
          });
          if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
            const n = new Notification(`New order ${o.ref}`, { body: `${o.name} · ${inr(o.total)}`, tag: o.ref });
            n.onclick = () => {
              window.focus();
              adminGo(`#/orders/${o.ref}`);
              n.close();
            };
          }
        }
        loadAlerts();
        if (adminRouteNow().startsWith('#/dashboard')) {
          setDashboardReloadKey((k) => k + 1);
        }
      }
    } catch {}
  }, [chime, loadAlerts, refreshCounts]);

  const signOut = useCallback((message = '') => {
    setAdmin(null);
    adminRef.current = null;
    setToken(null);
    setShowPassword(false);
    setCodeStep(null);
    setCodeInput('');
    clearInterval(pulseTimerRef.current);
    clearInterval(alertsTimerRef.current);
    setPaletteOpen(false);
    setAlertsOpen(false);
    setSigninError(message);
  }, []);

  const enter = useCallback(
    (me) => {
      adminRef.current = me;
      setAdmin(me);
      setSigninError('');
      // /admin itself (or an old /admin#/… link): open the dashboard, or the page the old link named
      if (!adminRouteNow()) {
        adminGo(adminRouteFromOldHash(window.location.hash) || '#/dashboard', { replace: true });
      }
      setRouteInfo(parseAdminHash(me.role));
      clearInterval(pulseTimerRef.current);
      clearInterval(alertsTimerRef.current);
      sinceRef.current = null;
      pulse();
      loadAlerts();
      pulseTimerRef.current = setInterval(pulse, PULSE_MS);
      alertsTimerRef.current = setInterval(loadAlerts, ALERTS_MS);
    },
    [loadAlerts, pulse]
  );

  // Initial client mount: theme, sound setting, saved email, auto token auth check, hashchange, Ctrl+K.
  useEffect(() => {
    const t = currentTheme();
    setTheme(t);
    setThemeState(t);

    try {
      setSoundOn(localStorage.getItem('tl-admin-sound') !== 'off');
      const saved = localStorage.getItem('tl-admin-email');
      if (saved) setEmailInput(saved);
    } catch {}

    onSignedOut((msg) => {
      if (adminRef.current) signOut(msg || 'Please sign in again.');
    });

    if (!hasToken()) {
      setAuthChecked(true);
    } else {
      api('/me')
        .then((res) => enter(res.admin))
        .catch(() => signOut(''))
        .finally(() => setAuthChecked(true));
    }

    const onDocClick = (e) => {
      if (alertsRef.current && !alertsRef.current.hidden && !e.target.closest?.('#alerts') && !e.target.closest?.('#bell')) {
        setAlertsOpen(false);
      }
    };

    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (adminRef.current) {
          setPaletteOpen(true);
          setPaletteQuery('');
          setPaletteRes(null);
          setPaletteActive(0);
          setTimeout(() => paletteInputRef.current?.focus(), 0);
        }
      } else if (
        e.key === '/' &&
        adminRef.current &&
        !paletteOpenRef.current &&
        !/input|textarea|select/i.test(document.activeElement?.tagName || '') &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault();
        setPaletteOpen(true);
        setPaletteQuery('');
        setPaletteRes(null);
        setPaletteActive(0);
        setTimeout(() => paletteInputRef.current?.focus(), 0);
      } else if (e.key === 'Escape') {
        setAlertsOpen(false);
      }
    };

    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);

    return () => {
      clearInterval(pulseTimerRef.current);
      clearInterval(alertsTimerRef.current);
      clearTimeout(searchTimerRef.current);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [enter, loadAlerts, signOut]);

  useEffect(() => {
    if (authChecked && !admin) {
      setTimeout(() => {
        if (emailRef.current?.value) passwordRef.current?.focus();
        else emailRef.current?.focus();
      }, 0);
    }
  }, [authChecked, admin]);

  useEffect(() => {
    if (admin) {
      document.title = `${routeInfo.section} · TranzLife Admin`;
    } else {
      document.title = 'TranzLife Admin';
    }
  }, [admin, routeInfo.section]);

  // the "Resend code" countdown
  useEffect(() => {
    if (resendLeft <= 0) return undefined;
    const t = setTimeout(() => setResendLeft((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendLeft]);

  const showPasswordStep = () => {
    setCodeStep(null);
    setCodeInput('');
    setResendLeft(0);
  };

  const showCodeStep = (r) => {
    setCodeStep({ challenge: r.challenge, to: r.to, expiresMinutes: r.expiresMinutes });
    setCodeInput('');
    setResendLeft(r.resendIn || 30);
    setTimeout(() => codeRef.current?.focus(), 0);
  };

  const finishSignIn = (r) => {
    const email = emailInput.trim();
    setToken(r.token, remember);
    if (email) {
      try {
        localStorage.setItem('tl-admin-email', email);
      } catch {}
    }
    setPasswordInput('');
    setShowPassword(false);
    showPasswordStep();
    enter(r.admin);
  };

  const signingInRef = useRef(false);
  const submitSignIn = async (code = codeInput) => {
    if (signingInRef.current) return;
    signingInRef.current = true;
    setSigninError('');
    setSigningIn(true);
    try {
      if (codeStep) {
        finishSignIn(await api('/login/verify', { challenge: codeStep.challenge, code: code.trim() }));
      } else {
        const r = await api('/login', { email: emailInput.trim(), password: passwordInput });
        if (r.step === 'code') showCodeStep(r);
        else finishSignIn(r);
      }
    } catch (ex) {
      setSigninError(ex.message);
      // this code cannot be used any more (expired, or too many wrong tries): start again from the password
      if (codeStep && (ex.status === 410 || ex.status === 429)) showPasswordStep();
      else if (codeStep) setTimeout(() => codeRef.current?.select(), 0);
    } finally {
      signingInRef.current = false;
      setSigningIn(false);
    }
  };

  const handleSignIn = (e) => {
    e.preventDefault();
    submitSignIn();
  };

  // the code is digits only, and is sent as soon as all six are in
  const onCodeInput = (e) => {
    const value = e.target.value.replace(/\D/g, '').slice(0, 6);
    setCodeInput(value);
    if (value.length === 6) submitSignIn(value);
  };

  const resendCode = async () => {
    setSigninError('');
    setResendLeft(1);   // keeps the button off while the request runs
    try {
      showCodeStep(await api('/login', { email: emailInput.trim(), password: passwordInput }));
    } catch (ex) {
      setSigninError(ex.message);
      setResendLeft(0);
    }
  };

  const backToPassword = () => {
    showPasswordStep();
    setSigninError('');
    setTimeout(() => passwordRef.current?.focus(), 0);
  };

  // Search palette entries
  const qLower = paletteQuery.toLowerCase();
  const visiblePages = PAGES.filter(
    ([, label, , o = {}]) => (!o.owner || admin?.role === 'owner') && (!paletteQuery || label.toLowerCase().includes(qLower))
  );
  const paletteItems = [
    ...(paletteRes?.orders || []).map((o) => ({
      group: 'Orders',
      title: o.ref,
      sub: o.name,
      meta: `${o.status === 'paid' && o.deliveryStep ? STEP[o.deliveryStep] : PAYMENT[o.status]?.label || o.status} · ${inr(o.total)}`,
      href: `#/orders/${o.ref}`,
      mono: true
    })),
    ...(paletteRes?.customers || []).map((c) => ({
      group: 'Customers',
      title: c.name || '(no name yet)',
      sub: [c.phone && `+91 ${c.phone}`, c.email].filter(Boolean).join(' · '),
      href: `#/customers/${c.id}`
    })),
    ...(paletteRes?.products || []).map((p) => ({
      group: 'Products',
      title: shortName(p.name),
      sub: p.size,
      meta: p.trackStock ? `${num(p.available)} available` : 'stock not counted',
      href: `#/products/${p.id}`
    })),
    ...visiblePages.map(([href, label]) => ({ group: 'Go to', title: label, href }))
  ];
  const paletteNothing =
    paletteQuery.trim().length >= 2 &&
    paletteRes &&
    !paletteRes.orders?.length &&
    !paletteRes.customers?.length &&
    !paletteRes.products?.length;

  useEffect(() => {
    if (!paletteOpen) return;
    paletteListRef.current?.querySelectorAll('.pop-item')[paletteActive]?.scrollIntoView({ block: 'nearest' });
  }, [paletteOpen, paletteActive]);

  const alertItems = lastAlerts.items || [];
  const alertTotal =
    alertItems.filter((a) => a.tone !== 'info').reduce((n, a) => n + a.count, 0) ||
    alertItems.reduce((n, a) => n + a.count, 0);

  const countMap = {
    notifications: counts.notifications > 0 ? { val: counts.notifications, title: `${counts.notifications} new` } : null,
    orders: counts.to_pack > 0 ? { val: counts.to_pack, title: `${counts.to_pack} to pack` } : null,
    shipments:
      counts.ready_to_ship > 0 ? { val: counts.ready_to_ship, title: `${counts.ready_to_ship} paid, not shipped yet` } : null,
    returns: counts.returns > 0 ? { val: counts.returns, title: 'pending returns or return refunds due' } : null,
    support: counts.support > 0 ? { val: counts.support, title: 'open order support tickets' } : null,
    enquiries: counts.enquiries > 0 ? { val: counts.enquiries, title: 'new enquiries' } : null,
    licences: counts.licences > 0 ? { val: counts.licences, title: 'expired or expiring soon' } : null
  };

  const navGroups = NAV.map(([title, links]) => [title, links.filter(([, , , o = {}]) => !o.owner || admin?.role === 'owner')]);
  const openGroup = navGroups.find(([, links]) => links.some(([, label]) => label === routeInfo.section)) || navGroups[0];
  const openPage = openGroup[1].find(([, label]) => label === routeInfo.section);
  if (openPage) lastInGroupRef.current[openGroup[0]] = openPage[0];

  // keep the open page's tab in sight when its row is wider than the screen
  useEffect(() => {
    const row = subtabsRef.current;
    const tab = row?.querySelector('[aria-current="page"]');
    if (tab) row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: 'smooth' });
  }, [admin, routeInfo.section]);

  const signOutNow = () => {
    api('/logout', {}).catch(() => {});
    signOut('');
  };

  const refreshCountsOrPulse = useCallback(
    (c) => {
      if (c) refreshCounts(c);
      else pulse();
    },
    [pulse, refreshCounts]
  );

  const goHash = useCallback((route) => {
    adminGo(route);
  }, []);

  // a page of the panel was opened (/admin/orders, /admin/order?ref=…): show it. A filter changing the query of the
  // open page (adminReplaceUrl) is not a new page, so only the path and the id of a detail page count here.
  useEffect(() => {
    if (!adminRef.current) return;
    const parsed = parseAdminHash(adminRef.current.role);
    setRouteInfo(parsed);
    setAlertsOpen(false);
    if (parsed.section === 'Orders') setUnseen(0);
    window.scrollTo(0, 0);
    loadAlerts();
  }, [pathname, placeId, loadAlerts]);

  const renderActiveView = () => {
    if (!admin) return null;
    const { key, match, params } = routeInfo;
    const commonProps = {
      admin,
      params,
      go: goHash,
      refreshCounts: refreshCountsOrPulse,
      alerts: loadAlerts,
      onChange: loadAlerts
    };

    switch (key) {
      case 'dashboard':
        return <DashboardView {...commonProps} reloadSignal={dashboardReloadKey} />;
      case 'notifications':
        return (
          <NotificationsView
            {...commonProps}
            icons={NOTIFICATION_ICONS}
            seenAt={localStorage.getItem(NOTIFICATIONS_SEEN)}
            onSeen={onNotificationsSeen}
            reloadSignal={notifReloadKey}
          />
        );
      case 'orders_list':
        return <OrdersListView {...commonProps} reloadSignal={ordersReloadKey} />;
      case 'order_detail':
        return <OrderDetailView key={`ord:${match[1]}`} refCode={match[1]} {...commonProps} />;
      case 'shipments':
        return <ShipmentsView {...commonProps} />;
      case 'returns':
        return <ReturnsView {...commonProps} />;
      case 'support':
        return <SupportView {...commonProps} />;
      case 'payments':
        return <PaymentsView {...commonProps} />;
      case 'customers_list':
        return <CustomersListView {...commonProps} />;
      case 'customer_detail':
        return <CustomerDetailView key={`cust:${match[1]}`} id={match[1]} {...commonProps} />;
      case 'products_list':
        return <ProductsListView {...commonProps} />;
      case 'product_new':
        return <ProductFormView key="product:new" id={null} {...commonProps} />;
      case 'product_edit':
        return <ProductFormView key={`product:${match[1]}`} id={match[1]} {...commonProps} />;
      case 'stories_list':
        return <StoriesListView {...commonProps} />;
      case 'story_new':
        return <StoryFormView key="story:new" id={null} {...commonProps} />;
      case 'story_edit':
        return <StoryFormView key={`story:${match[1]}`} id={match[1]} {...commonProps} />;
      case 'inventory':
        return <InventoryView {...commonProps} />;
      case 'compliance':
        return <ComplianceView {...commonProps} />;
      case 'analytics':
        return <AnalyticsView {...commonProps} />;
      case 'reviews':
        return <ReviewsView {...commonProps} />;
      case 'enquiries':
        return <EnquiriesView {...commonProps} />;
      case 'team':
        return <TeamView {...commonProps} />;
      case 'system':
        return <SystemView {...commonProps} />;
      case 'activity':
        return <ActivityView {...commonProps} />;
      case 'account':
        return <AdminAccountView {...commonProps} />;
      default:
        return <DashboardView {...commonProps} reloadSignal={dashboardReloadKey} />;
    }
  };

  let lastGroup = null;

  return (
    <>
      <main id="signin" className="signin" hidden={!authChecked || Boolean(admin)}>
        <form id="signinForm" className="card signin-card" noValidate onSubmit={handleSignIn}>
          <Link href="/" className="brand brand-lg" title="Back to the website" aria-label="TranzLife Admin, back to the website">
            <span className="brand-seal" aria-hidden="true">
              <img src="/assets/logo-emblem.webp" alt="" width={108} height={88} />
            </span>
            <span className="brand-text" aria-hidden="true">
              <span className="brand-word" />
              <span className="brand-tag">Admin</span>
            </span>
          </Link>
          <div className="signin-head">
            <h1>Welcome back</h1>
            <p className="muted">Sign in to manage orders, products and customers.</p>
          </div>
          <div id="signinCreds" className="signin-step" hidden={Boolean(codeStep)}>
          <label className="field">
            <span>Email</span>
            <input
              ref={emailRef}
              id="signinEmail"
              type="text"
              autoComplete="username"
              inputMode="email"
              placeholder="you@tranzlife.in"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
            />
          </label>
          <label className="field">
            <span>Password</span>
            <div className="password-wrap">
              <input
                ref={passwordRef}
                id="signinPassword"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
              />
              <button
                type="button"
                className="password-eye"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
                title={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-6.5 0-10-7-10-7a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A10.94 10.94 0 0 1 12 5c6.5 0 10 7 10 7a18.5 18.5 0 0 1-2.16 3.19" />
                    <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                    <path d="M2 2l20 20" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </label>
          <label className="check small">
            <input
              id="signinRemember"
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />{' '}
            <span>Stay signed in on this device</span>
          </label>
          </div>
          {/* Step 2, only when the server asks for the emailed code (ADMIN_LOGIN_OTP) */}
          <div id="signinCodeStep" className="signin-step" hidden={!codeStep}>
            <p id="signinCodeHint" className="muted signin-code-hint" aria-live="polite">
              {codeStep
                ? `We emailed a 6-digit code to ${codeStep.to}. It is valid for ${codeStep.expiresMinutes} minutes. Check your spam folder if it does not arrive.`
                : ''}
            </p>
            <label className="field">
              <span>6-digit code</span>
              {/* one real input, see-through, over six boxes that show its digits */}
              <div className={`signin-otp${signinError && codeInput.length === 6 ? ' is-error' : ''}${signingIn ? ' is-busy' : ''}`}>
                <input
                  ref={codeRef}
                  id="signinCode"
                  className="signin-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  pattern="[0-9]*"
                  aria-describedby="signinCodeHint"
                  value={codeInput}
                  onChange={onCodeInput}
                />
                <div className="signin-otp-boxes" aria-hidden="true">
                  {Array.from({ length: 6 }, (_, i) => (
                    <span key={i} className={codeInput[i] ? 'filled' : i === codeInput.length ? 'active' : undefined}>
                      {codeInput[i] || ''}
                    </span>
                  ))}
                </div>
              </div>
            </label>
            <div className="signin-code-actions">
              <button id="signinBack" className="btn ghost small" type="button" onClick={backToPassword}>
                ← Back
              </button>
              <button id="signinResend" className="btn ghost small" type="button" disabled={resendLeft > 0} onClick={resendCode}>
                {resendLeft > 0 ? `Resend code in ${resendLeft}s` : 'Resend code'}
              </button>
            </div>
          </div>
          <button id="signinSubmit" className="btn primary wide" type="submit" disabled={signingIn}>
            {codeStep ? 'Verify and sign in' : 'Sign in'}
          </button>
          <p id="signinError" className="form-error" role="alert" hidden={!signinError}>
            {signinError}
          </p>
          <Link href="/" className="back-link">
            ← Back to the TranzLife website
          </Link>
        </form>
      </main>

      <div id="shell" className="shell" hidden={!admin}>
        <aside id="sidebar" className="sidebar" aria-label="Main menu">
          <div className="side-head">
            <AdminLink href="#/dashboard" className="brand" aria-label="TranzLife Admin, dashboard">
              <span className="brand-seal" aria-hidden="true">
                <img src="/assets/logo-emblem.webp" alt="" width={54} height={44} />
              </span>
              <span className="brand-text" aria-hidden="true">
                <span className="brand-word" />
                <span className="brand-tag">Admin</span>
              </span>
            </AdminLink>
          </div>

          <nav id="nav" className="nav" aria-label="Admin sections">
            {admin &&
              navGroups.map(([title, shown], gIdx) => {
                return (
                  <div className="nav-group" key={title || gIdx}>
                    {title && <span className="nav-title">{title}</span>}
                    {shown.map(([href, label, path, o = {}]) => {
                      const c = o.count ? countMap[o.count] : null;
                      return (
                        <AdminLink
                          key={href}
                          href={href}
                          aria-current={routeInfo.section === label ? 'page' : 'false'}
                        >
                          <AdminIcon path={path} />
                          <span>{label}</span>
                          {o.count && (
                            <span className="count" hidden={!c} title={c?.title || undefined}>
                              {c?.val ?? ''}
                            </span>
                          )}
                        </AdminLink>
                      );
                    })}
                  </div>
                );
              })}
          </nav>

          <div className="side-foot">
            <AdminLink id="meLink" className="me" href="#/account">
              <span id="meAvatar" className="avatar" aria-hidden="true">
                {admin ? initials(admin.name) : ''}
              </span>
              <span>
                <b id="meName">{admin?.name || ''}</b>
                <small id="meRole">{admin?.role || ''}</small>
              </span>
            </AdminLink>
            <div className="side-actions">
              <Link href="/" className="btn ghost small" title="Open the live website">
                Website ↗
              </Link>
              <button
                id="signOut"
                className="btn ghost small"
                type="button"
                onClick={signOutNow}
              >
                Sign out
              </button>
            </div>
          </div>
        </aside>

        <div className="main-col">
          <header className="topbar">
            <AdminLink href="#/dashboard" className="top-logo" aria-label="TranzLife Admin, dashboard">
              <img src="/assets/logo-emblem.webp" alt="" width={44} height={36} />
            </AdminLink>

            <button
              id="searchOpen"
              className="search-btn"
              type="button"
              aria-label="Search orders, customers and products"
              onClick={() => {
                setPaletteOpen(true);
                setPaletteQuery('');
                setPaletteRes(null);
                setPaletteActive(0);
                setTimeout(() => paletteInputRef.current?.focus(), 0);
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.35-4.35" />
              </svg>
              <span className="search-text">Search orders, customers, products…</span> <kbd>Ctrl K</kbd>
            </button>

            <div className="top-actions">
              <button
                id="newOrders"
                className="new-orders"
                type="button"
                hidden={!unseen}
                onClick={() => {
                  setUnseen(0);
                  if (adminRouteNow() === '#/orders') setOrdersReloadKey((k) => k + 1);
                  else adminGo('#/orders');
                }}
              >
                <span id="newCount">{unseen}</span> new
              </button>

              <button
                id="themeToggle"
                className="icon-btn"
                type="button"
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
                onClick={() => {
                  const next = theme === 'dark' ? 'light' : 'dark';
                  setTheme(next);
                  setThemeState(next);
                }}
              >
                <svg className="ico-moon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
                </svg>
                <svg className="ico-sun" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
                </svg>
              </button>

              <button
                id="soundToggle"
                className="icon-btn"
                type="button"
                aria-pressed={soundOn}
                aria-label="Sound for new orders"
                title="Sound for new orders"
                onClick={() => {
                  const next = !soundOn;
                  soundOnRef.current = next;
                  setSoundOn(next);
                  try {
                    localStorage.setItem('tl-admin-sound', next ? 'on' : 'off');
                  } catch {}
                  toast(next ? 'Sound on for new orders.' : 'Sound off for new orders.');
                  if (next) {
                    chime();
                    if ('Notification' in window && Notification.permission === 'default') {
                      Notification.requestPermission();
                    }
                  }
                }}
              >
                <svg className="ico-sound" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M11 5 6 9H2v6h4l5 4zM15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
                <svg className="ico-mute" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M11 5 6 9H2v6h4l5 4zM23 9l-6 6M17 9l6 6" />
                </svg>
              </button>

              <div className="bell-wrap">
                <button
                  ref={bellRef}
                  id="bell"
                  className="icon-btn"
                  type="button"
                  aria-label={`Alerts${alertTotal ? `, ${alertTotal}` : ''}`}
                  aria-expanded={alertsOpen}
                  aria-controls="alerts"
                  onClick={(e) => {
                    e.stopPropagation();
                    const next = !alertsOpen;
                    setAlertsOpen(next);
                    if (next) loadAlerts();
                  }}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                  <span id="bellCount" className="dot" hidden={!alertTotal}>
                    {alertTotal > 99 ? '99+' : alertTotal}
                  </span>
                </button>

                <div ref={alertsRef} id="alerts" className="popover alerts" role="dialog" aria-label="Needs your attention" hidden={!alertsOpen}>
                  <p className="eyebrow pop-title">Needs your attention</p>
                  {alertItems.length ? (
                    alertItems.map((a, idx) => (
                      <AdminLink key={`${a.href}:${idx}`} className="pop-item" href={a.href} onClick={() => setAlertsOpen(false)}>
                        <strong className={`num tone-${a.tone}`}>{num(a.count)}</strong>
                        <span>
                          <b>{a.label}</b>
                          {a.detail && <small>{a.detail}</small>}
                        </span>
                        <span aria-hidden="true">→</span>
                      </AdminLink>
                    ))
                  ) : (
                    <p className="muted pad">✓ All clear. Nothing waiting.</p>
                  )}
                </div>
              </div>
            </div>
          </header>

          {/* phones and tablets: the pages of the open bottom tab */}
          {admin && openGroup[1].length > 1 && (
            <nav ref={subtabsRef} id="subtabs" className="subtabs" aria-label={`${openGroup[0] || 'Home'} pages`}>
              {openGroup[1].map(([href, label, path, o = {}]) => {
                const c = o.count ? countMap[o.count] : null;
                return (
                  <AdminLink key={href} href={href} aria-current={routeInfo.section === label ? 'page' : 'false'}>
                    <AdminIcon path={path} />
                    {label}
                    {c && <span className="count" title={c.title}>{c.val}</span>}
                  </AdminLink>
                );
              })}
              {openGroup[0] === 'Settings' && (
                <>
                  <Link href="/">Website ↗</Link>
                  <button id="tabSignOut" type="button" onClick={signOutNow}>Sign out</button>
                </>
              )}
            </nav>
          )}

          <main id="view" className="view" tabIndex={-1}>
            {renderActiveView()}
          </main>
        </div>

        <nav id="tabbar" className="tabbar" aria-label="Admin sections">
          {admin &&
            TAB_GROUPS.map(([title, label, path]) => {
              const links = navGroups.find(([t]) => t === title)[1];
              // Shipments counts the same paid orders as Orders does, so it is left out of the tab's total
              const waiting = links.reduce((n, [, , , o = {}]) => n + (o.count && o.count !== 'shipments' ? Number(countMap[o.count]?.val) || 0 : 0), 0);
              return (
                <AdminLink
                  key={label}
                  href={openGroup[0] === title ? links[0][0] : lastInGroupRef.current[title] || links[0][0]}
                  aria-current={openGroup[0] === title ? 'page' : 'false'}
                >
                  <AdminIcon path={path} />
                  {label}
                  {waiting > 0 && <span className="dot">{waiting > 99 ? '99+' : waiting}</span>}
                </AdminLink>
              );
            })}
        </nav>
      </div>

      <div id="palette" className="palette-wrap" hidden={!paletteOpen}>
        <div className="palette-scrim" onClick={() => setPaletteOpen(false)} />
        <div className="palette" role="dialog" aria-label="Search">
          <div className="palette-input">
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.35-4.35" />
            </svg>
            <input
              ref={paletteInputRef}
              id="paletteInput"
              type="search"
              placeholder="Order number, customer name or phone, product, page…"
              autoComplete="off"
              role="combobox"
              aria-expanded="true"
              aria-controls="paletteList"
              aria-label="Search"
              value={paletteQuery}
              onChange={(e) => {
                const q = e.target.value;
                setPaletteQuery(q);
                setPaletteActive(0);
                setPaletteRes(null);
                clearTimeout(searchTimerRef.current);
                if (q.trim().length < 2) return;
                const seq = ++searchSeqRef.current;
                searchTimerRef.current = setTimeout(async () => {
                  try {
                    const res = await api(`/search?q=${encodeURIComponent(q.trim())}`);
                    if (seq === searchSeqRef.current && paletteOpenRef.current) setPaletteRes(res);
                  } catch {}
                }, 180);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setPaletteOpen(false);
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setPaletteActive((cur) => Math.min(cur + 1, Math.max(0, paletteItems.length - 1)));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setPaletteActive((cur) => Math.max(cur - 1, 0));
                } else if (e.key === 'Enter' && paletteItems[paletteActive]) {
                  e.preventDefault();
                  adminGo(paletteItems[paletteActive].href);
                  setPaletteOpen(false);
                }
              }}
            />
            <kbd>Esc</kbd>
          </div>
          <div id="paletteList" ref={paletteListRef} className="palette-list" role="listbox">
            {paletteNothing && (
              <p className="muted pad">{`No orders, customers or products match “${paletteQuery}”.`}</p>
            )}
            {paletteItems.map((it, idx) => {
              const showGroup = it.group !== lastGroup;
              lastGroup = it.group;
              const isSelected = idx === paletteActive;
              return (
                <div key={`${it.group}:${it.href}:${idx}`} style={{ display: 'contents' }}>
                  {showGroup && <p className="eyebrow palette-group">{it.group}</p>}
                  <AdminLink
                    className={`pop-item${isSelected ? ' on' : ''}`}
                    href={it.href}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setPaletteActive(idx)}
                    onClick={() => setPaletteOpen(false)}
                  >
                    <span>
                      <b className={it.mono ? 'mono' : undefined}>{it.title}</b>
                      {it.sub && <small>{it.sub}</small>}
                    </span>
                    {it.meta && <em>{it.meta}</em>}
                  </AdminLink>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <AdminToastHost />
      <AdminFormDialog />
    </>
  );
}
