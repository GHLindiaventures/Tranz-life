'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';
import { thumbs } from '../../site/state.js';
import { toast } from '../ui/toast.js';
import { account, logout, onUser, ready } from '../../features/account/account-state.js';
import { openLogin } from '../../features/account/login-dialog.js';
import { renderCart } from '../../features/cart/cart.js';
import { loadCatalogue } from '../../features/products/catalogue.js';
import { SHOTS } from '../../features/products/product-images.js';
import { initAdminShortcut } from '../../utils/admin-shortcut.js';

const VIEW_LOADING = () => <p className="ac-loading" role="status">Loading your account…</p>;
const AddressesView = dynamic(() => import('./AddressesView.jsx'), { loading: VIEW_LOADING });
const NotificationsView = dynamic(() => import('./NotificationsView.jsx'), { loading: VIEW_LOADING });
const OrderDetailView = dynamic(() => import('./OrderDetailView.jsx'), { loading: VIEW_LOADING });
const OrdersListView = dynamic(() => import('./OrdersListView.jsx'), { loading: VIEW_LOADING });
const ProfileView = dynamic(() => import('./ProfileView.jsx'), { loading: VIEW_LOADING });

const VALID_VIEWS = new Set(['orders', 'notifications', 'profile', 'addresses']);

function parseAccountHash() {
  if (typeof window === 'undefined') return { view: 'orders', ref: null };
  const [view, ref] = window.location.hash.replace(/^#/, '').split('/');
  return { view: VALID_VIEWS.has(view) ? view : 'orders', ref: ref ? decodeURIComponent(ref) : null };
}

// Account area shell: hash routing (#orders, #orders/<ref>, #notifications, #profile, #addresses), sidebar & login state.
export default function AccountShell() {
  const [booted, setBooted] = useState(false);
  const [user, setUserState] = useState(null);
  // start like the server-rendered page; the effect below switches to the #section in the address bar
  const [route, setRoute] = useState({ view: 'orders', ref: null });
  const [notifBadge, setNotifBadge] = useState(0);
  const [ordersReloadKey, setOrdersReloadKey] = useState(0);

  const mainRef = useRef(null);
  const routeRef = useRef(route);
  routeRef.current = route;

  const refreshNotifBadge = useCallback(() => {
    if (!user) {
      setNotifBadge(0);
      return;
    }
    account
      .notifications()
      .then((d) => setNotifBadge(d.unreadCount || 0))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    Object.assign(thumbs, SHOTS);
    initAdminShortcut();
    loadCatalogue().then((changed) => {
      if (changed) renderCart();
    });

    const syncRoute = () => setRoute(parseAccountHash());
    syncRoute();

    const onOrdered = () => {
      if (routeRef.current.view === 'orders') {
        setOrdersReloadKey((k) => k + 1);
      } else {
        account
          .notifications()
          .then((d) => setNotifBadge(d.unreadCount || 0))
          .catch(() => {});
      }
    };

    const unsubUser = onUser((u) => setUserState(u));
    ready.finally(() => setBooted(true));

    window.addEventListener('hashchange', syncRoute);
    document.addEventListener('tl:login-done', syncRoute);
    document.addEventListener('tl:ordered', onOrdered);

    return () => {
      unsubUser();
      window.removeEventListener('hashchange', syncRoute);
      document.removeEventListener('tl:login-done', syncRoute);
      document.removeEventListener('tl:ordered', onOrdered);
    };
  }, []);

  // Fetch unread badge + restore accessible focus on main pane whenever route or auth changes.
  useEffect(() => {
    if (!booted) return;
    if (user && route.view !== 'notifications') {
      refreshNotifBadge();
    } else if (!user) {
      setNotifBadge(0);
    }
    mainRef.current?.focus({ preventScroll: true });
  }, [booted, user, route.view, route.ref, refreshNotifBadge]);

  const initial = (user?.name || user?.loginEmail || user?.phone || '?').charAt(0).toUpperCase();
  const badgeText = notifBadge > 99 ? '99+' : String(notifBadge || '');

  return (
    <main className="ac-page">
      <div className="wrap ac-layout">
        <aside className="ac-side" id="acSide" hidden={!booted || !user}>
          <div className="ac-card ac-me">
            <span className="ac-avatar" aria-hidden="true">
              {initial}
            </span>
            <p>
              <small>Hello,</small>
              <b>{user?.name || 'TranzLife customer'}</b>
            </p>
          </div>
          <nav className="ac-card ac-nav" aria-label="Your account">
            <a href="#orders" aria-current={route.view === 'orders' ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z" />
                <path d="M4 7.5 12 12l8-4.5M12 12v9" />
              </svg>
              My Orders<i aria-hidden="true">›</i>
            </a>
            <a href="#notifications" aria-current={route.view === 'notifications' ? 'page' : undefined}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
              Notifications
              <span className="ac-badge" hidden={!notifBadge}>
                {badgeText}
              </span>
            </a>
            <p className="ac-nav-h">Account settings</p>
            <a href="#profile" aria-current={route.view === 'profile' ? 'page' : undefined}>
              Profile information
            </a>
            <a href="#addresses" aria-current={route.view === 'addresses' ? 'page' : undefined}>
              Manage addresses
            </a>
            <button
              type="button"
              onClick={async () => {
                await logout();
                toast("You're logged out");
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14" />
                <path d="M10 16.5 5.5 12 10 7.5M5.5 12H15" />
              </svg>
              Log out
            </button>
          </nav>
        </aside>

        <section className="ac-main" id="acMain" ref={mainRef} tabIndex={-1} aria-live="polite">
          {!booted ? (
            <p className="ac-loading">Loading your account…</p>
          ) : !user ? (
            <div className="ac-card ac-empty ac-welcome">
              <h1 className="ac-h">Your TranzLife account</h1>
              <p>
                Log in with your mobile number to see your orders, follow their delivery and keep your addresses for a
                faster checkout.
              </p>
              <button
                className="ac-btn"
                type="button"
                onClick={() => openLogin({ reason: 'Log in to see your orders and saved addresses.' })}
              >
                Log in with your mobile number
              </button>
            </div>
          ) : route.view === 'orders' ? (
            route.ref ? (
              <OrderDetailView orderRefCode={route.ref} onChange={refreshNotifBadge} />
            ) : (
              <OrdersListView reloadKey={ordersReloadKey} />
            )
          ) : route.view === 'notifications' ? (
            <NotificationsView onBadge={setNotifBadge} />
          ) : route.view === 'profile' ? (
            <ProfileView user={user} />
          ) : (
            <AddressesView user={user} />
          )}
        </section>
      </div>
    </main>
  );
}
