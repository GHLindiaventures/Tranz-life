'use client';
import Link from 'next/link';
import { ROUTES } from '../../utils/routes.js';
import { Fragment, useEffect, useRef, useState } from 'react';
import { putNotifications, refresh, useAccountData } from '../../features/account/account-cache.js';
import { account } from '../../features/account/account-state.js';
import { dayDateTime } from '../../features/account/order-status.js';
import { AcHead, AcSkeleton, EmptyArt, NotifIcon } from './AccountExtras.jsx';
import { ShowMore, useShown } from './ShowMore.jsx';

// Today / This week / Earlier, by the notification's time (newest first, as the server sends them)
function groupOf(iso) {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return 'Earlier';
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  if (at >= start) return 'Today';
  if (at >= new Date(start.getTime() - 6 * 864e5)) return 'This week';
  return 'Earlier';
}

const idOf = (n) => n.id || `${n.orderRef}:${n.at}`;

// the message with its order number kept on one line (the browser would break it at a dash)
function Message({ n }) {
  const parts = n.orderRef ? n.message.split(n.orderRef) : [n.message];
  return parts.map((text, i) => (
    <Fragment key={i}>
      {i > 0 && <span className="ac-notif-no">{n.orderRef}</span>}
      {text}
    </Fragment>
  ));
}

// Customer notifications feed. Opening it marks everything as read, so the number in the menu goes away; what was new
// keeps its "New" label until the customer leaves the page.
export default function NotificationsView() {
  const { data, error } = useAccountData('notifications');
  const [fresh, setFresh] = useState(() => new Set());
  const marking = useRef(false);
  const { shown, more } = useShown('notifications');

  useEffect(() => {
    refresh('notifications', 10e3);
  }, []);

  useEffect(() => {
    if (!data?.unreadCount || marking.current) return;
    marking.current = true;
    setFresh((prev) => new Set([...prev, ...data.notifications.filter((n) => n.unread).map(idOf)]));
    account
      .markNotificationsRead()
      .then(putNotifications)
      .catch(() => {})   // the number stays, and the next visit tries again
      .finally(() => {
        marking.current = false;
      });
  }, [data]);

  if (error) {
    return (
      <>
        <AcHead icon="notifications" title="Notifications" sub="Updates on your orders, payments and returns." />
        <div className="ac-card ac-empty">
          <p>{error}</p>
          <button className="ac-btn ghost" type="button" onClick={() => refresh('notifications')}>
            Try again
          </button>
        </div>
      </>
    );
  }

  if (!data) {
    return (
      <>
        <AcHead icon="notifications" title="Notifications" sub="Updates on your orders, payments and returns." />
        <AcSkeleton kind="list" rows={4} label="Loading notifications…" />
      </>
    );
  }

  const list = data.notifications || [];
  const groups = [];
  list.slice(0, shown).forEach((n, idx) => {
    const g = groupOf(n.at);
    if (!groups.length || groups[groups.length - 1].name !== g) groups.push({ name: g, items: [] });
    groups[groups.length - 1].items.push({ n, idx });
  });

  return (
    <>
      <AcHead icon="notifications" title="Notifications" sub="Updates on your orders, payments and returns." />

      {list.length ? (
        <div className="ac-notif-groups">
          {groups.map((g) => (
            <section className="ac-notif-group" key={g.name} aria-label={g.name}>
              <h2 className="ac-notif-gh">{g.name}</h2>
              <div className="ac-list">
          {g.items.map(({ n, idx }) => (
            <Link className={`ac-card ac-notif${n.unread || fresh.has(idOf(n)) ? ' unread' : ''}`} key={n.id || `${n.orderRef}:${idx}`} href={ROUTES.order(n.orderRef)}>
              <NotifIcon title={n.title} tone={n.tone} />
              <div className="ac-notif-top">
                <span className={`ac-chip ${n.tone || 'ok'}`}>
                  <i aria-hidden="true" />
                  <b>{n.title}</b>
                  {(n.unread || fresh.has(idOf(n))) && <span className="ac-notif-new">New</span>}
                </span>
                <small>{dayDateTime(n.at)}</small>
              </div>
              <p className="ac-notif-msg"><Message n={n} /></p>
              <span className="ac-notif-ref">Order <u>{n.orderRef}</u></span>
              <span className="ac-notif-go" aria-hidden="true">View order</span>
            </Link>
          ))}
              </div>
            </section>
          ))}
          <ShowMore shown={shown} total={list.length} onMore={more} what="notifications" />
        </div>
      ) : (
        <div className="ac-card ac-empty">
          <EmptyArt />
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
