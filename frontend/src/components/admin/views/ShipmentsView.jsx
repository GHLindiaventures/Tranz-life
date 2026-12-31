'use client';
// The Shipments page: every paid order from "to ship" to "delivered", in one place. It shows how shipping is set up
// (Shiprocket, or by hand), checks the Shiprocket connection on request (sign-in, pickup address, wallet), and books
// the courier or prints the label right from the list. Each order still opens in full on its own page. The boxes card
// sets the box sizes the checkout packs orders into (and so the delivery charge); an owner edits them.
import AdminLink from '../AdminLink.jsx';
import { adminPath, adminReplaceUrl } from '../../../features/admin/routes.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ago, api, dateTime, formDialog, inr, num, plural, toast } from '../../../features/admin/lib.js';
import { Badge, DataTable, DeliveryBadge, Empty, Loading, PageHead, Pager, Problem } from '../AdminUi.jsx';

const TABS = [
  ['ready_to_ship', 'To ship', 'Paid or cash on delivery, not on its way yet. Book the courier, pack the parcel, print the label and stick it on.'],
  ['booking_failed', 'Booking failed', 'Shiprocket could not book these. Fix the reason shown (wallet, PIN code or warehouse), then book again.'],
  ['shipped', 'On the way', 'With the courier. Tracking updates move them to "Out for delivery" and "Delivered" by themselves.'],
  ['delivery_failed', 'Delivery failed', 'The courier is bringing these back. Call the customer, then book again, or cancel the order and refund it.'],
  ['delivered', 'Delivered', 'With the customer.']
];

const SHIPROCKET_APP = 'https://app.shiprocket.in';
const trackUrl = (awb) => `https://shiprocket.co/tracking/${encodeURIComponent(awb)}`;
const LOW_WALLET = 200;

const lastCourierUpdate = (o) => [...(o.history || [])].reverse().find((e) => e.type === 'courier_update') || null;

function shipQuery({ tab, q, page }) {
  const p = new URLSearchParams();
  if (tab && tab !== 'ready_to_ship') p.set('tab', tab);
  if (q) p.set('q', q);
  if (page > 1) p.set('page', page);
  return p.toString();
}

// Book courier / Print label, right in the list
function RowActions({ order: o, onDone }) {
  const [busy, setBusy] = useState(false);
  const canBook = o.courierBooking && (o.status === 'paid' || o.status === 'cod') && [null, 'packed', 'returned'].includes(o.deliveryStep);
  const canLabel = o.courierBooking && o.shipment?.booked && ['shipped', 'out_for_delivery'].includes(o.deliveryStep);
  if (!canBook && !canLabel) return null;

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast(err.message, { tone: 'bad' });
    } finally {
      setBusy(false);
    }
  };

  const book = () =>
    run(async () => {
      const again = o.deliveryStep === 'returned';
      const done = await formDialog({
        title: `${again ? 'Book a new courier' : 'Book a courier'} for ${o.ref}?`,
        text: `Shiprocket picks the courier, gives the tracking number (AWB) and books the pickup at your pickup address. ${o.customer.name} is emailed. Then pack the parcel, print the label and stick it on.`,
        fields: [],
        submit: again ? 'Book again' : 'Book courier',
        onSubmit: () => api(`/orders/${o.ref}/book-courier`, {})
      });
      if (done) {
        toast(`${o.ref}: booked with ${done.courier}, AWB ${done.trackingNo}`, { tone: 'ok' });
        onDone();
      }
    });

  const label = () =>
    run(async () => {
      const tab = window.open('', '_blank');
      try {
        const { url } = await api(`/orders/${o.ref}/label`);
        if (tab) tab.location.href = url;
        else window.location.href = url;
      } catch (err) {
        tab?.close();
        throw err;
      }
    });

  return (
    <div className="actions">
      {canBook && (
        <button className="btn small primary" type="button" disabled={busy} onClick={book}>
          {o.deliveryStep === 'returned' ? 'Book again' : 'Book courier'}
        </button>
      )}
      {canLabel && (
        <button className="btn small ghost" type="button" disabled={busy} onClick={label}>
          Label
        </button>
      )}
    </div>
  );
}

function columns(reload) {
  return [
    {
      title: 'Order',
      cell: (o) => (
        <>
          <AdminLink className="link mono" href={`#/orders/${o.ref}`}>
            {o.ref}
          </AdminLink>
          <span className="sub">{o.paidAt ? `Paid ${ago(o.paidAt)}` : dateTime(o.createdAt)}</span>
        </>
      )
    },
    {
      title: 'Ship to',
      cell: (o) => (
        <>
          {o.customer.name}
          <span className="sub">
            {[o.customer.city, o.customer.pincode].filter(Boolean).join(' · ')}
          </span>
        </>
      )
    },
    {
      title: 'Items',
      class: 'hide-narrow',
      cell: (o) => (
        <>
          {plural(o.items.reduce((n, i) => n + i.qty, 0), 'item')}
          <span className="sub">{inr(o.total)}</span>
          {o.status === 'cod' && (
            <>
              {' '}
              <Badge tone="wait">COD · to collect</Badge>
            </>
          )}
        </>
      )
    },
    {
      title: 'Parcel',
      class: 'hide-narrow',
      cell: (o) =>
        o.parcel ? (
          <>
            {o.parcel.box} · {num(o.parcel.weightG)} g
            <span className="sub">
              {o.parcel.courier ? `${o.parcel.courier}${o.shipping ? ` · charged ${inr(o.shipping)}` : ' · free delivery'}` : 'flat fee'}
              {o.parcel.pickup ? ` · from ${o.parcel.pickup}` : ''}
            </span>
          </>
        ) : (
          <span className="faint">—</span>
        )
    },
    {
      title: 'Courier',
      cell: (o) =>
        o.trackingNo ? (
          <>
            {o.courier}
            <span className="sub mono">
              {o.shipment?.booked ? (
                <a className="link" href={trackUrl(o.trackingNo)} target="_blank" rel="noreferrer">
                  {o.trackingNo} ↗
                </a>
              ) : (
                o.trackingNo
              )}
            </span>
          </>
        ) : (
          <span className="faint">—</span>
        )
    },
    {
      title: 'Status',
      cell: (o) => {
        const update = lastCourierUpdate(o);
        return (
          <>
            <DeliveryBadge order={o} />
            {o.shipment?.error && !['shipped', 'out_for_delivery', 'delivered'].includes(o.deliveryStep) ? (
              <span className="sub" style={{ color: 'var(--bad)' }}>
                {o.shipment.error}
              </span>
            ) : update && o.deliveryStep !== 'delivered' ? (
              <span className="sub">
                {update.detail?.status} · {ago(update.at)}
              </span>
            ) : null}
          </>
        );
      }
    },
    { title: '', class: 'right', cell: (o) => <RowActions order={o} onDone={reload} /> }
  ];
}

function walletTone(balance) {
  if (balance == null) return ['Unknown', 'wait'];
  if (balance <= 0) return ['Empty: bookings will fail', 'bad'];
  if (balance < LOW_WALLET) return ['Low: recharge soon', 'wait'];
  return ['OK', 'ok'];
}

// what the server is set up with, and (on request) what Shiprocket says right now
function SetupCards({ setup }) {
  const [check, setCheck] = useState(null);
  const [checking, setChecking] = useState(false);

  if (!setup.enabled) {
    return (
      <div className="note warn">
        <b>Shiprocket is not set up on this server.</b> Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD (the API user from
        Shiprocket → Settings → API) in the server settings and restart it. Until then, ship by hand: open an order and
        use “Ship…” with the courier and its tracking number.
      </div>
    );
  }

  const runCheck = async () => {
    setChecking(true);
    try {
      const res = await api('/shipping/check');
      setCheck(res);
    } catch (err) {
      toast(err.message, { tone: 'bad' });
    } finally {
      setChecking(false);
    }
  };

  const rows = [];
  if (check?.login) {
    rows.push([
      'Sign-in (API user)',
      check.login.ok ? `${setup.apiUser} signs in` : check.login.error,
      check.login.ok ? ['Working', 'ok'] : ['Action needed', 'bad']
    ]);
  }
  if (check?.pickups) {
    const { list, missing } = check.pickups;
    const used = list.filter((w) => w.used);
    for (const w of used) {
      rows.push([
        `Warehouse “${w.name}”`,
        `${[w.city, w.pincode].filter(Boolean).join(' ')}${w.phoneVerified ? ' · ships the orders nearest to it' : ' · phone not verified yet: verify it in Shiprocket, or this warehouse cannot be booked'}`,
        w.phoneVerified ? ['Working', 'ok'] : ['Check', 'wait']
      ]);
    }
    if (missing.length) {
      rows.push([
        'Warehouses not found',
        `Shiprocket has no pickup address named ${missing.map((n) => `“${n}”`).join(', ')}. Fix the name in Shiprocket or in SHIPROCKET_PICKUP_LOCATIONS.`,
        ['Action needed', 'bad']
      ]);
    }
    if (!used.length) {
      rows.push([
        'Warehouses',
        list.length
          ? `None of Shiprocket’s pickup addresses (${list.map((w) => w.name).join(', ')}) is set to ship. Check SHIPROCKET_PICKUP_LOCATIONS.`
          : 'No pickup address yet, so no delivery charge can be worked out. Add one in Shiprocket → Settings → Pickup Addresses.',
        ['Action needed', 'bad']
      ]);
    }
  }
  if (check?.wallet) {
    const w = check.wallet;
    rows.push([
      'Wallet',
      w.ok ? `${inr(w.balance)} · couriers are paid from it when you book` : w.error,
      w.ok ? walletTone(w.balance) : ['Check', 'wait']
    ]);
  }

  return (
    <div className="grid-2 section">
      <section className="card">
        <h2>Shiprocket</h2>
        <dl className="kv">
          <dt>API user</dt>
          <dd>{setup.apiUser}</dd>
          <dt>Warehouses</dt>
          <dd>
            {setup.pickups
              ? `${setup.pickups.map((n) => `“${n}”`).join(', ')}: each order ships from the nearest`
              : 'Every pickup address in Shiprocket: each order ships from the one nearest the customer (cheapest courier, then quickest)'}
          </dd>
          <dt>Booking</dt>
          <dd>
            {setup.auto ? (
              'Automatic: each order is booked the moment it is paid, and the label is emailed to the team. A failed booking is tried again every 30 minutes.'
            ) : setup.autoPaused ? (
              <>
                <Badge tone="wait">Paused</Badge> <small>Payments are in test mode, so no real courier is booked by itself. Press “Book courier” on each order.</small>
              </>
            ) : (
              'By staff: press “Book courier” on each order'
            )}
          </dd>
          <dt>Tracking updates</dt>
          <dd>
            {setup.webhook ? (
              <Badge tone="ok">On</Badge>
            ) : (
              <>
                <Badge tone="wait">Off</Badge> <small>Set SHIPROCKET_WEBHOOK_TOKEN and add the webhook in Shiprocket</small>
              </>
            )}
          </dd>
          <dt>Delivery charge</dt>
          <dd>The cheapest courier to the customer’s PIN code, for the box below (free from ₹999)</dd>
        </dl>
      </section>

      <section className="card">
        <h2>Connection</h2>
        {rows.length ? (
          <ul className="rows checks-list">
            {rows.map(([title, detail, [text, tone]]) => (
              <li key={title}>
                <span>
                  <b>{title}</b>
                  <small>{detail}</small>
                </span>
                <Badge tone={tone}>{text}</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">Ask Shiprocket now whether the API user signs in, which warehouses (pickup addresses) ship, and whether the wallet has money. A warehouse just added in Shiprocket is used from then on.</p>
        )}
        <div className="actions" style={{ marginTop: 12 }}>
          <button className="btn" type="button" disabled={checking} onClick={runCheck}>
            {checking ? 'Checking…' : check ? 'Check again' : 'Check connection'}
          </button>
          {check?.checkedAt && <span className="hint">Checked {dateTime(check.checkedAt)}</span>}
        </div>
      </section>
    </div>
  );
}

// the boxes the checkout packs an order into: the smallest that holds all its units. Their size and the products'
// packed weights decide the courier's rate, so the delivery charge.
function BoxesCard({ boxes, isOwner, onChange }) {
  const fields = (b = {}) => [
    { name: 'name', label: 'Name', value: b.name || '', required: true },
    { name: 'length', label: 'Length (cm)', value: b.length ?? '', type: 'number', required: true },
    { name: 'breadth', label: 'Breadth (cm)', value: b.breadth ?? '', type: 'number', required: true },
    { name: 'height', label: 'Height (cm)', value: b.height ?? '', type: 'number', required: true },
    { name: 'maxUnits', label: 'Holds up to (units)', value: b.maxUnits ?? '', type: 'number', required: true }
  ];
  const edit = async (b) => {
    const res = await formDialog({
      title: b ? `Edit the ${b.name} box` : 'Add a box',
      text: 'Measure the box from outside. An order goes into the smallest box that holds all its units.',
      fields: fields(b),
      submit: b ? 'Save box' : 'Add box',
      onSubmit: (v) => api(b ? `/shipping/boxes/${b.id}` : '/shipping/boxes', v)
    });
    if (res?.boxes) onChange(res.boxes);
  };
  const remove = async (b) => {
    const res = await formDialog({
      title: `Remove the ${b.name} box?`,
      text: 'Orders that would have used it go into the next bigger box.',
      fields: [],
      submit: 'Remove box',
      danger: true,
      onSubmit: () => api(`/shipping/boxes/${b.id}/delete`, {})
    });
    if (res?.boxes) onChange(res.boxes);
  };
  const run = (fn) => fn().catch((err) => toast(err.message, { tone: 'bad' }));

  return (
    <section className="card section">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h2>Boxes</h2>
          <p className="hint">
            An order goes into the smallest box that holds all its units; the courier’s rate depends on its size and the
            products’ packed weight (set on each product).
          </p>
        </div>
        {isOwner && (
          <div className="page-actions">
            <button className="btn small" type="button" onClick={() => run(() => edit(null))}>
              Add box
            </button>
          </div>
        )}
      </div>
      <DataTable
        columns={[
          { title: 'Box', cell: (b) => <b>{b.name}</b> },
          { title: 'Size (cm)', cell: (b) => `${b.length} × ${b.breadth} × ${b.height}` },
          { title: 'Holds', cell: (b) => plural(b.maxUnits, 'unit') },
          {
            title: '',
            class: 'right',
            cell: (b) =>
              isOwner ? (
                <div className="actions" style={{ justifyContent: 'flex-end' }}>
                  <button className="btn small ghost" type="button" onClick={() => run(() => edit(b))}>
                    Edit
                  </button>
                  {boxes.length > 1 && (
                    <button className="btn small ghost" type="button" onClick={() => run(() => remove(b))}>
                      Remove
                    </button>
                  )}
                </div>
              ) : null
          }
        ]}
        rows={boxes}
        rowKey={(b) => b.id}
      />
      {!isOwner && <p className="hint">An owner changes the boxes.</p>}
    </section>
  );
}

export default function ShipmentsView({ params, refreshCounts, admin }) {
  const [tab, setTab] = useState(params.get('tab') || 'ready_to_ship');
  const [searchInput, setSearchInput] = useState(params.get('q') || '');
  const [qVal, setQVal] = useState(params.get('q') || '');
  const [page, setPage] = useState(Number(params.get('page')) || 1);
  const [reloadKey, setReloadKey] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const pageRef = useRef(null);
  const typingRef = useRef(0);
  const reqSeqRef = useRef(0);

  const load = useCallback(
    async (st) => {
      const seq = ++reqSeqRef.current;
      const qs = shipQuery(st);
      adminReplaceUrl(`#/shipments${qs ? `?${qs}` : ''}`);
      setError(null);
      try {
        const res = await api(`/shipping?${new URLSearchParams({ tab: st.tab, q: st.q, page: String(st.page) })}`);
        if (seq !== reqSeqRef.current) return;
        setData(res);
        refreshCounts?.(res.counts);
      } catch (err) {
        if (seq === reqSeqRef.current) setError(err);
      }
    },
    [refreshCounts]
  );

  useEffect(() => {
    load({ tab, q: qVal, page });
  }, [tab, qVal, page, reloadKey, load]);

  useEffect(() => () => clearTimeout(typingRef.current), []);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);
  const about = TABS.find(([key]) => key === tab)?.[2];

  return (
    <div className="page" ref={pageRef}>
      <PageHead
        title="Shipments"
        sub="Paid orders from booking the courier to delivery."
        actions={
          <a className="btn" href={SHIPROCKET_APP} target="_blank" rel="noreferrer">
            Open Shiprocket ↗
          </a>
        }
      />

      {data && <SetupCards setup={data.setup} />}
      {data?.boxes?.length > 0 && (
        <BoxesCard
          boxes={data.boxes}
          isOwner={admin?.role === 'owner'}
          onChange={(boxes) => setData((d) => ({ ...d, boxes }))}
        />
      )}

      {/* the stages and the search in one row; the search drops below only when there is no room */}
      <div className="tabs-row section">
        <nav className="tabs" aria-label="Shipment stage">
          {TABS.map(([key, label]) => (
            <a
              key={key}
              href={adminPath(`#/shipments?${shipQuery({ tab: key, q: qVal, page: 1 })}`)}
              aria-current={key === tab ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                setTab(key);
                setPage(1);
              }}
            >
              {label}
              {data && <em>{num(data.counts[key] || 0)}</em>}
            </a>
          ))}
        </nav>
        <input
          type="search"
          aria-label="Search shipments"
          placeholder="Order number, name, phone or email"
          value={searchInput}
          onChange={(e) => {
            const val = e.target.value;
            setSearchInput(val);
            clearTimeout(typingRef.current);
            typingRef.current = setTimeout(() => {
              setQVal(val.trim());
              setPage(1);
            }, 350);
          }}
        />
      </div>
      {about && (
        <p className="hint" style={{ margin: '10px 0 16px' }}>
          {about}
        </p>
      )}

      {error ? (
        <Problem err={error} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          {data.orders.length ? (
            <DataTable columns={columns(reload)} rows={data.orders} rowKey={(o) => o.ref} />
          ) : (
            <Empty text={qVal ? 'No orders match this search.' : 'Nothing here right now.'} />
          )}
          <p className="pager faint">{data.total ? plural(data.total, 'order') : null}</p>
          <Pager
            page={page}
            pages={data.pages}
            go={(p) => {
              setPage(p);
              pageRef.current?.scrollIntoView();
            }}
          />
        </>
      )}
    </div>
  );
}
