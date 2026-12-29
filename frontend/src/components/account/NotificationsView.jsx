'use client';
import Link from 'next/link';
import { ROUTES } from '../../utils/routes.js';
import { useCallback, useEffect, useState } from 'react';
import { toast } from '../ui/toast.js';
import { account } from '../../features/account/account-state.js';
import { dayDateTime } from '../../features/account/order-status.js';

// Customer notifications feed with unread indicator and "Mark all as read" action.
export default function NotificationsView({ onBadge }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [marking, setMarking] = useState(false);

  const load = useCallback(async () => {
    setError('');
    setData(null);
    try {
      const res = await account.notifications();
      setData(res);
      onBadge?.(res.unreadCount || 0);
    } catch (err) {
      setError(err.message);
    }
  }, [onBadge]);

  useEffect(() => {
    load();
  }, [load]);

  const markAllRead = async () => {
    setMarking(true);
    try {
      const updated = await account.markNotificationsRead();
      toast('All notifications marked as read');
      setData(updated);
      onBadge?.(updated.unreadCount || 0);
    } catch (err) {
      toast(err.message);
    } finally {
      setMarking(false);
    }
  };

  if (error) {
    return (
      <>
        <h1 className="ac-h">Notifications</h1>
        <div className="ac-card ac-empty">
          <p>{error}</p>
          <button className="ac-btn ghost" type="button" onClick={load}>
            Try again
          </button>
        </div>
      </>
    );
  }

  if (!data) {
    return (
      <>
        <h1 className="ac-h">Notifications</h1>
        <p className="ac-loading" role="status">Loading notifications…</p>
      </>
    );
  }

  const list = data.notifications || [];
  const unread = data.unreadCount || 0;

  return (
    <>
      <div className="ac-head-row">
        <h1 className="ac-h">Notifications</h1>
        {unread > 0 && (
          <button className="ac-btn ghost sm" type="button" disabled={marking} onClick={markAllRead}>
            {marking ? 'Updating…' : 'Mark all as read'}
          </button>
        )}
      </div>

      {list.length ? (
        <div className="ac-list">
          {list.map((n, idx) => (
            <Link className={`ac-card ac-notif${n.unread ? ' unread' : ''}`} key={n.id || `${n.orderRef}:${idx}`} href={ROUTES.order(n.orderRef)}>
              <div className="ac-notif-top">
                <span className={`ac-chip ${n.tone || 'ok'}`}>
                  <i aria-hidden="true" />
                  <b>{n.title}</b>
                  {n.unread && <span className="ac-notif-new">New</span>}
                </span>
                <small>{dayDateTime(n.at)}</small>
              </div>
              <p className="ac-notif-msg">{n.message}</p>
              <span className="ac-notif-ref">Order <u>{n.orderRef}</u></span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="ac-card ac-empty">
          <h2>No notifications yet</h2>
          <p>Updates when your order is placed, confirmed, shipped, or cancelled will show up here.</p>
          <Link className="ac-btn" href="/#shop">
            Shop now
          </Link>
        </div>
      )}
    </>
  );
}
