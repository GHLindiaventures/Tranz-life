'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { toast } from '../ui/toast.js';
import {
  currentUser,
  loginLabel,
  loginMode,
  logout,
  onUser,
  ready
} from '../../features/account/account-state.js';
import { openLogin } from '../../features/account/login-dialog.js';
import { ROUTES } from '../../utils/routes.js';

const ASKED = 'tl-login-asked';

const ICONS = {
  person: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8.5" r="3.8" />
      <path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4s6.1 1.8 7.5 5.4" />
    </svg>
  ),
  orders: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5z" />
      <path d="M4 7.5 12 12l8-4.5M12 12v9" />
    </svg>
  ),
  bell: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  ),
  profile: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" />
      <circle cx="9" cy="11" r="2.2" />
      <path d="M5.8 16.2c.7-1.5 1.8-2.2 3.2-2.2s2.5.7 3.2 2.2M14.5 10h3.5M14.5 13.5h3.5" />
    </svg>
  ),
  pin: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </svg>
  ),
  help: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
      <path d="M4 14h3v5H5.5A1.5 1.5 0 0 1 4 17.5zM20 14h-3v5h1.5a1.5 1.5 0 0 0 1.5-1.5z" />
      <path d="M17 19c0 1.1-1.8 2-4 2" />
    </svg>
  ),
  out: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14" />
      <path d="M10 16.5 5.5 12 10 7.5M5.5 12H15" />
    </svg>
  )
};

// Header person icon button + signed-in account menu dropdown.
export default function AccountMenu() {
  const [user, setUserState] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const firstLinkRef = useRef(null);

  useEffect(() => {
    const unsub = onUser((u) => {
      setUserState(u);
      if (!u) setMenuOpen(false);
    });

    const askToLogIn = async () => {
      await ready;
      if (currentUser() || !loginMode()) return;
      try {
        if (sessionStorage.getItem(ASKED)) return;
        sessionStorage.setItem(ASKED, '1');
      } catch {}
      openLogin({ reason: 'Added to your bag. Log in to keep your bag, check out faster and follow your order.' });
    };

    const onPointerDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener('tl:added', askToLogIn);
    document.addEventListener('pointerdown', onPointerDown);

    return () => {
      unsub();
      document.removeEventListener('tl:added', askToLogIn);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  // Close the dropdown automatically whenever the user scrolls the page.
  useEffect(() => {
    if (!menuOpen) return;
    const startY = window.scrollY;
    const onScroll = () => {
      if (Math.abs(window.scrollY - startY) > 6) setMenuOpen(false);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [menuOpen]);

  const initial = (user?.name || user?.loginEmail || user?.phone || '').trim().charAt(0).toUpperCase() || '';

  const toggleMenu = async () => {
    await ready;
    if (!currentUser()) {
      openLogin();
      return;
    }
    setMenuOpen((prev) => {
      const next = !prev;
      if (next) setTimeout(() => firstLinkRef.current?.focus(), 0);
      return next;
    });
  };

  return (
    <div
      ref={wrapRef}
      className={`acct${user ? ' in' : ''}`}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && menuOpen) {
          setMenuOpen(false);
          btnRef.current?.focus();
        }
      }}
    >
      <button
        ref={btnRef}
        className="acct-btn"
        type="button"
        aria-label={user ? 'Your account' : 'Log in'}
        aria-controls={user ? 'acctMenu' : undefined}
        aria-expanded={user ? String(menuOpen) : undefined}
        onClick={toggleMenu}
      >
        {ICONS.person}
        <b className="acct-initial" aria-hidden="true">
          {initial}
        </b>
      </button>
      <div className="acct-menu" id="acctMenu" hidden={!menuOpen}>
        <p className="acct-hi">
          <span>Hello,</span>
          <b>{user?.name || 'TranzLife customer'}</b>
          <small>{user ? loginLabel(user) : ''}</small>
        </p>
        <Link ref={firstLinkRef} href={ROUTES.orders} onClick={() => setMenuOpen(false)}>
          {ICONS.orders}My Orders
        </Link>
        <Link href={ROUTES.notifications} onClick={() => setMenuOpen(false)}>
          {ICONS.bell}Notifications
        </Link>
        <Link href={ROUTES.profile} onClick={() => setMenuOpen(false)}>
          {ICONS.profile}My Profile
        </Link>
        <Link href={ROUTES.addresses} onClick={() => setMenuOpen(false)}>
          {ICONS.pin}Saved addresses
        </Link>
        <Link href={ROUTES.contact} onClick={() => setMenuOpen(false)}>
          {ICONS.help}Contact us
        </Link>
        <button
          type="button"
          onClick={async () => {
            setMenuOpen(false);
            await logout();
            toast("You're logged out");
          }}
        >
          {ICONS.out}Log out
        </button>
      </div>
    </div>
  );
}
