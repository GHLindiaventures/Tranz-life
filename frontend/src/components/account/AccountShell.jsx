'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { thumbs } from '../../site/state.js';
import { toast } from '../ui/toast.js';
import { account, logout, onUser, ready } from '../../features/account/account-state.js';
import { openLogin } from '../../features/account/login-dialog.js';
import { renderCart } from '../../features/cart/cart.js';
import { loadCatalogue } from '../../features/products/catalogue.js';
import { SHOTS } from '../../features/products/product-images.js';
import { initAdminShortcut } from '../../utils/admin-shortcut.js';
import { ROUTES } from '../../utils/routes.js';

export const AccountContext = createContext(null);
export const useAccount = () => useContext(AccountContext);

// which sidebar entry a path belongs to: /account/order?ref=… is part of My Orders
function viewOf(pathname) {
  const seg = (pathname || '').replace(/\/+$/, '').split('/')[2] || 'orders';
  return seg === 'order' ? 'orders' : seg;
}

// The account area around every /account/* page: sidebar, login gate and the signed-in customer.
// The pages themselves (orders, order, notifications, profile, addresses) are routes in app/(account)/account/.
export default function AccountShell({ children }) {
  const pathname = usePathname();
  const view = viewOf(pathname);
  const [booted, setBooted] = useState(false);
  const [user, setUserState] = useState(null);
  const [notifBadge, setNotifBadge] = useState(0);
  const [ordersReloadKey, setOrdersReloadKey] = useState(0);

  const mainRef = useRef(null);
  const viewRef = useRef(view);
  viewRef.current = view;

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

    const onOrdered = () => {
      if (viewRef.current === 'orders') {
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
    document.addEventListener('tl:ordered', onOrdered);

    return () => {
      unsubUser();
      document.removeEventListener('tl:ordered', onOrdered);
    };
  }, []);

  // unread badge, and focus on the page's content (for screen readers) whenever the page or the login changes
  useEffect(() => {
    if (!booted) return;
    if (user && view !== 'notifications') {
      refreshNotifBadge();
    } else if (!user) {
      setNotifBadge(0);
    }
    mainRef.current?.focus({ preventScroll: true });
  }, [booted, user, pathname, view, refreshNotifBadge]);

  const initial = (user?.name || user?.loginEmail || user?.phone || '?').charAt(0).toUpperCase();
  const badgeText = notifBadge > 99 ? '99+' : String(notifBadge || '');
  const current = (v) => (view === v ? 'page' : undefined);

  return (
    <AccountContext.Provider value={{ user, ordersReloadKey, refreshNotifBadge, setNotifBadge }}>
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
              <Link href={ROUTES.orders} aria-current={current('orders')}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z" />
                  <path d="M4 7.5 12 12l8-4.5M12 12v9" />
                </svg>
                My Orders<i aria-hidden="true">›</i>
              </Link>
              <Link href={ROUTES.notifications} aria-current={current('notifications')}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                Notifications
                <span className="ac-badge" hidden={!notifBadge}>
                  {badgeText}
                </span>
              </Link>
              <p className="ac-nav-h">Account settings</p>
              <Link href={ROUTES.profile} aria-current={current('profile')}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M4 21a8 8 0 0 1 16 0" />
                </svg>
                Profile information
              </Link>
              <Link href={ROUTES.addresses} aria-current={current('addresses')}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" />
                  <circle cx="12" cy="9.5" r="2.5" />
                </svg>
                Manage addresses
              </Link>
              <Link href={ROUTES.contact} aria-current={current('contact')}>
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
                  <path d="M4 14h3v5H5.5A1.5 1.5 0 0 1 4 17.5zM20 14h-3v5h1.5a1.5 1.5 0 0 0 1.5-1.5z" />
                  <path d="M17 19c0 1.1-1.8 2-4 2" />
                </svg>
                Contact us
              </Link>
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
              <p className="ac-loading" role="status">Loading your account…</p>
            ) : !user ? (
              <div className="ac-card ac-empty ac-welcome">
                <h1 className="ac-h">Your TranzLife account</h1>
                <p>
                  Log in with your mobile number to see your orders, follow their delivery and keep your addresses for
                  a faster checkout.
                </p>
                <button
                  className="ac-btn"
                  type="button"
                  onClick={() => openLogin({ reason: 'Log in to see your orders and saved addresses.' })}
                >
                  Log in with your mobile number
                </button>
              </div>
            ) : (
              children
            )}
          </section>
        </div>
      </main>
    </AccountContext.Provider>
  );
}
