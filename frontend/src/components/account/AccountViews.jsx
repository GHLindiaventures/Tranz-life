'use client';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { accountRouteFromHash, ROUTES } from '../../utils/routes.js';
import { useAccount } from './AccountShell.jsx';

// The account pages' content, one component per route (app/(account)/account/*/page.jsx). Each view's code loads
// only when its page is opened.
const VIEW_LOADING = () => <p className="ac-loading" role="status">Loading your account…</p>;
const AddressesView = dynamic(() => import('./AddressesView.jsx'), { loading: VIEW_LOADING });
const NotificationsView = dynamic(() => import('./NotificationsView.jsx'), { loading: VIEW_LOADING });
const OrderDetailView = dynamic(() => import('./OrderDetailView.jsx'), { loading: VIEW_LOADING });
const OrdersListView = dynamic(() => import('./OrdersListView.jsx'), { loading: VIEW_LOADING });
const ProfileView = dynamic(() => import('./ProfileView.jsx'), { loading: VIEW_LOADING });
const ContactView = dynamic(() => import('./ContactView.jsx'), { loading: VIEW_LOADING });

// /account: opens My Orders, or the page an old /account#… link asked for
export function AccountHome() {
  const router = useRouter();
  useEffect(() => {
    router.replace(accountRouteFromHash(window.location.hash));
  }, [router]);
  return VIEW_LOADING();
}

export function OrdersPage() {
  const { ordersReloadKey } = useAccount();
  return <OrdersListView reloadKey={ordersReloadKey} />;
}

// /account/order?ref=<order ref>
export function OrderPage() {
  const ref = useSearchParams().get('ref');
  const router = useRouter();
  const { refreshNotifBadge } = useAccount();
  useEffect(() => {
    if (!ref) router.replace(ROUTES.orders);
  }, [ref, router]);
  return ref ? <OrderDetailView key={ref} orderRefCode={ref} onChange={refreshNotifBadge} /> : VIEW_LOADING();
}

export function NotificationsPage() {
  const { setNotifBadge } = useAccount();
  return <NotificationsView onBadge={setNotifBadge} />;
}

export function ProfilePage() {
  const { user } = useAccount();
  return <ProfileView user={user} />;
}

export function AddressesPage() {
  const { user } = useAccount();
  return <AddressesView user={user} />;
}

export function ContactPage() {
  const { user } = useAccount();
  return <ContactView user={user} />;
}

export { VIEW_LOADING };
