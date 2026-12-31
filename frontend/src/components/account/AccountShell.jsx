'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { thumbs } from '../../site/state.js';
import { toast } from '../ui/toast.js';
import { refresh, useAccountData } from '../../features/account/account-cache.js';
import { logout, onUser, ready } from '../../features/account/account-state.js';
import { openLogin } from '../../features/account/login-dialog.js';
import { renderCart } from '../../features/cart/cart.js';
import { loadCatalogue } from '../../features/products/catalogue.js';
import { SHOTS } from '../../features/products/product-images.js';
import { initAdminShortcut } from '../../utils/admin-shortcut.js';
import { ROUTES } from '../../utils/routes.js';
import { AcIcon, AcSkeleton } from './AccountExtras.jsx';

export const AccountContext = createContext(null);
export const useAccount = () => useContext(AccountContext);

// The pages' code, fetched while the browser is idle so that the first click on a tab does not wait for it.
const preloadViews = () => Promise.all([
  import('./OrdersListView.jsx'), import('./OrderDetailView.jsx'), import('./NotificationsView.jsx'),
  import('./ProfileView.jsx'), import('./AddressesView.jsx'), import('./ContactView.jsx')
]).catch(() => {});

// which tab a path belongs to: /account/order?ref=… is part of My Orders
function viewOf(pathname) {
  const seg = (pathname || '').replace(/\/+$/, '').split('/')[2] || 'orders';
  return seg === 'order' ? 'orders' : seg;
}

// The account area around every /account/* page: the side menu (who is logged in, the sections), the login gate and the
// signed-in customer. On a phone the menu sits on top, its links in one row that swipes sideways.
// The pages themselves (orders, order, notifications, profile, addresses) are routes in app/(account)/account/.
export default function AccountShell({ children }) {
  const pathname = usePathname();
  const view = viewOf(pathname);
  const [booted, setBooted] = useState(false);
  const [user, setUserState] = useState(null);
  const notifBadge = useAccountData('notifications').data?.unreadCount || 0;
  const tabsRef = useRef(null);

  const mainRef = useRef(null);

  useEffect(() => {
    Object.assign(thumbs, SHOTS);
    initAdminShortcut();
    loadCatalogue().then((changed) => {
      if (changed) renderCart();
    });

    const unsubUser = onUser((u) => setUserState(u));
    ready.finally(() => setBooted(true));

    return () => unsubUser();
  }, []);

  // the orders when the customer logs in (My Orders then opens with the list already here), and the other pages' code once the browser has nothing better to do
  useEffect(() => {
    if (!user) return undefined;
    refresh('orders', 10e3);
    if (!window.requestIdleCallback) {
      const t = setTimeout(preloadViews, 1500);
      return () => clearTimeout(t);
    }
    const idle = window.requestIdleCallback(preloadViews, { timeout: 4000 });
    return () => window.cancelIdleCallback(idle);
  }, [user?.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  // unread badge, and focus on the page's content (for screen readers) whenever the page or the login changes
  useEffect(() => {
    if (!booted) return;
    if (user) refresh('notifications', 30e3);
    mainRef.current?.focus({ preventScroll: true });
  }, [booted, user, pathname, view]);

  const initial = (user?.name || user?.loginEmail || user?.phone || '?').charAt(0).toUpperCase();
  const badgeText = notifBadge > 99 ? '99+' : String(notifBadge || '');
  const current = (v) => (view === v ? 'page' : undefined);
  // the green pill that slides to the open tab: placed on the link's box, and kept there when the window or the menu changes
  useEffect(() => {
    const nav = tabsRef.current;
    if (!nav) return undefined;
    const place = () => {
      const on = nav.querySelector('[aria-current="page"]');
      if (!on) { nav.style.setProperty('--u-w', '0px'); return; }
      nav.style.setProperty('--u-x', `${on.offsetLeft}px`);
      nav.style.setProperty('--u-y', `${on.offsetTop}px`);
      nav.style.setProperty('--u-w', `${on.offsetWidth}px`);
      nav.style.setProperty('--u-h', `${on.offsetHeight}px`);
      // on a narrow screen the row scrolls sideways: bring the open tab into view
      const left = on.offsetLeft - nav.scrollLeft, right = left + on.offsetWidth;
      if (left < 0 || right > nav.clientWidth) nav.scrollTo({ left: on.offsetLeft - 16, behavior: 'smooth' });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [view, booted, user, notifBadge]);

  return (
    <AccountContext.Provider value={{ user }}>
      <main className="ac-page">
        <div className={`wrap ac-layout${booted && !user ? ' is-out' : ''}`}>
          {!booted && (
            <div className="ac-side ac-side-wait" aria-hidden="true">
              <div className="ac-me" />
              <div className="ac-side-bars">
                {[60, 70, 40, 55, 50].map((w, i) => <i className="ac-skel-bar" key={i} style={{ width: `${w}%` }} />)}
              </div>
            </div>
          )}
          {booted && user && (
            <aside className="ac-side">
              <div className="ac-me">
                <span className="ac-avatar" aria-hidden="true">{initial}</span>
                <div className="ac-me-copy">
                  <b>{user.name || 'TranzLife customer'}</b>
                  <span>{user.phone ? `+91 ${user.phone.slice(0, 5)} ${user.phone.slice(5)}` : user.loginEmail || user.email}</span>
                </div>
              </div>
              <nav className="ac-menu" ref={tabsRef} aria-label="Your account">
                <Link href={ROUTES.orders} aria-current={current('orders')}>
                  <AcIcon name="orders" />
                  My Orders
                </Link>
                <Link href={ROUTES.notifications} aria-current={current('notifications')}>
                  <AcIcon name="notifications" />
                  Notifications
                  <span className="ac-badge" hidden={!notifBadge} aria-label={`${notifBadge} unread`}>
                    {badgeText}
                  </span>
                </Link>
                <Link href={ROUTES.profile} aria-current={current('profile')}>
                  <AcIcon name="profile" />
                  Profile
                </Link>
                <Link href={ROUTES.addresses} aria-current={current('addresses')}>
                  <AcIcon name="addresses" />
                  Addresses
                </Link>
                <Link href={ROUTES.contact} aria-current={current('contact')}>
                  <AcIcon name="contact" />
                  Contact us
                </Link>
                <button
                  type="button"
                  className="ac-menu-out"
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
                <i className="ac-menu-pill" aria-hidden="true" />
              </nav>
            </aside>
          )}

          <section className="ac-main" id="acMain" key={view} ref={mainRef} tabIndex={-1} aria-live="polite">
            {!booted ? (
              <AcSkeleton kind="list" rows={2} label="Loading your account…" />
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
