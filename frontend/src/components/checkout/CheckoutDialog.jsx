'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { state, thumbs } from '../../site/state.js';
import { toast } from '../ui/toast.js';
import { SHIPPING } from '../../data/shipping.js';
import {
  getCheckoutServerSnapshot,
  getCheckoutSnapshot,
  markCheckoutClosed,
  subscribeCheckout
} from '../../features/checkout/checkout-store.js';
import { createGateway } from '../../features/checkout/gateway.js';
import { ICONS } from './PaymentIcons.jsx';
import { canBuy, findProduct, refreshCatalogue, shopProducts } from '../../features/products/catalogue.js';
import { inr } from '../../utils/format.js';
import { priceOrder } from '../../utils/order.js';
import CheckoutSummary from './CheckoutSummary.jsx';
import DeliveryStep from './DeliveryStep.jsx';
import DoneStep from './DoneStep.jsx';
import PaymentStep from './PaymentStep.jsx';

const POLL_MS = 15000;
const PROCESSING_POLL_MS = 4000;
const REORDER_MS = 700;

function SimActions({ amount, onSelect }) {
  return (
    <div className="co-sim-btns">
      <button className="btn-cream" type="button" data-sim="paid" onClick={() => onSelect('paid')}>
        <span>Customer pays {inr(amount)}</span>
        <i aria-hidden="true">→</i>
      </button>
      <div className="co-sim-alt">
        <button className="co-link" type="button" data-sim="declined" onClick={() => onSelect('declined')}>
          Bank declines
        </button>
        <button className="co-link" type="button" data-sim="no" onClick={() => onSelect(null)}>
          Customer backs out
        </button>
      </div>
    </div>
  );
}

// 3-step checkout modal dialog (Details -> Payment -> Receipt).
export default function CheckoutDialog() {
  const coSnap = useSyncExternalStore(subscribeCheckout, getCheckoutSnapshot, getCheckoutServerSnapshot);

  const [gw, setGw] = useState(null);
  const [mountHidden, setMountHidden] = useState(true);
  const [openClass, setOpenClass] = useState(false);

  const [lines, setLines] = useState([]);
  const [temporaryCart, setTemporaryCart] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [order, setOrder] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [view, setView] = useState('details');
  const [method, setMethod] = useState('upi');
  const [reordering, setReordering] = useState(false);
  const [liveStatus, setLiveStatus] = useState('');

  const [detailsError, setDetailsError] = useState('');
  const [payError, setPayError] = useState('');
  const [busy, setBusy] = useState({ msg: '', cancellable: false });
  const [hasPayCancel, setHasPayCancel] = useState(false);
  const [simState, setSimState] = useState(null); // { req, backFocus, resolve }
  // the delivery charge to the PIN code being typed: { state: idle | loading | ok | error, pin, data, error }
  const [quote, setQuote] = useState({ state: 'idle', pin: '', data: null, error: '' });

  const boxRef = useRef(null);
  const panelRef = useRef(null);
  const scrollRef = useRef(null);
  const busyCancelBtnRef = useRef(null);
  const simCardRef = useRef(null);
  const summaryRef = useRef(null);
  const paymentRef = useRef(null);

  const gwRef = useRef(null);
  const unpaidRef = useRef(null);
  const payRunRef = useRef(0);
  const payCancelRef = useRef(null);
  const lastFocusRef = useRef(null);
  const closeTimerRef = useRef(0);
  const rafRef = useRef(0);
  const reorderTimerRef = useRef(0);
  const reorderRunRef = useRef(0);
  const pollTimerRef = useRef(0);
  const pollCheckRef = useRef(null);
  const pendingQtyFocusRef = useRef(null);
  const pinRef = useRef('');
  const quoteRunRef = useRef(0);
  const quoteTimerRef = useRef(0);
  const linesRef = useRef(lines);
  linesRef.current = lines;

  const orderRefLive = useRef(null);
  const viewRef = useRef('details');
  const customerRef = useRef(null);
  const methodRef = useRef('upi');
  orderRefLive.current = order;
  viewRef.current = view;
  customerRef.current = customer;
  methodRef.current = method;

  // asks the server what delivery to this PIN code costs for these items (after a short pause, so typing does not ask
  // for every digit); only the latest answer is kept. The order is priced again on the server when it is placed.
  const askQuote = useCallback((pin, forLines) => {
    clearTimeout(quoteTimerRef.current);
    const run = ++quoteRunRef.current;
    if (!/^[1-9]\d{5}$/.test(pin) || !forLines.length || !gwRef.current?.quote) {
      setQuote({ state: 'idle', pin, data: null, error: '' });
      return;
    }
    setQuote({ state: 'loading', pin, data: null, error: '' });
    quoteTimerRef.current = setTimeout(async () => {
      try {
        const data = await gwRef.current.quote({ lines: forLines, pincode: pin });
        if (run === quoteRunRef.current) setQuote({ state: 'ok', pin, data, error: '' });
      } catch (err) {
        if (run === quoteRunRef.current) setQuote({ state: 'error', pin, data: null, error: err.message, code: err.code });
      }
    }, 300);
  }, []);

  const handlePincode = useCallback(
    (pin) => {
      if (pin === pinRef.current) return;
      pinRef.current = pin;
      askQuote(pin, linesRef.current);
    },
    [askQuote]
  );

  // the bag changed (or the gateway became ready) while the address is on screen: the same PIN code again
  useEffect(() => {
    if (view === 'details' && pinRef.current) askQuote(pinRef.current, lines);
  }, [lines, view, gw, askQuote]);

  useEffect(() => () => clearTimeout(quoteTimerRef.current), []);

  const leaveUnpaid = useCallback(() => {
    if (!unpaidRef.current) return;
    const ref = unpaidRef.current;
    unpaidRef.current = null;
    gwRef.current?.leave?.(ref);
  }, []);

  const stopPolling = useCallback(() => {
    clearInterval(pollTimerRef.current);
    pollTimerRef.current = 0;
    pollCheckRef.current = null;
  }, []);

  const cancelReorder = useCallback(() => {
    clearTimeout(reorderTimerRef.current);
    reorderRunRef.current++;
    setReordering(false);
  }, []);

  const setBusyState = useCallback((msg, cancellable = false) => {
    setBusy({ msg: msg || '', cancellable: Boolean(msg && cancellable) });
  }, []);

  const setPayCancel = useCallback((fn) => {
    payCancelRef.current = fn || null;
    setHasPayCancel(!!fn);
  }, []);

  useEffect(() => {
    if (busy.msg && busy.cancellable) {
      busyCancelBtnRef.current?.focus({ preventScroll: true });
    }
  }, [busy]);

  // Create payment gateway client-side only + bind pagehide, visibilitychange, and responsive summary fold.
  useEffect(() => {
    const gateway = createGateway();
    gwRef.current = gateway;
    setGw(gateway);
    if (!gateway.methods.includes(methodRef.current)) {
      setMethod(gateway.methods[0]);
    }

    const onVisibility = () => {
      if (!document.hidden && pollTimerRef.current) pollCheckRef.current?.();
    };
    const wide = window.matchMedia('(min-width: 861px)');
    const onWide = () => summaryRef.current?.setSummaryOpen(wide.matches);
    onWide();

    window.addEventListener('pagehide', leaveUnpaid);
    document.addEventListener('visibilitychange', onVisibility);
    wide.addEventListener('change', onWide);

    return () => {
      window.removeEventListener('pagehide', leaveUnpaid);
      document.removeEventListener('visibilitychange', onVisibility);
      wide.removeEventListener('change', onWide);
      stopPolling();
      cancelReorder();
      clearTimeout(closeTimerRef.current);
      cancelAnimationFrame(rafRef.current);
    };
  }, [cancelReorder, leaveUnpaid, stopPolling]);

  // Sync dialog opening whenever openCheckout() increments sessionId.
  useEffect(() => {
    if (!coSnap.isOpen) return;

    clearTimeout(closeTimerRef.current);
    cancelAnimationFrame(rafRef.current);
    stopPolling();
    cancelReorder();
    paymentRef.current?.resetForOrder?.();
    payRunRef.current++;
    setPayCancel(null);
    setBusyState('');
    setSimState(null);

    setLines(coSnap.lines);
    setTemporaryCart(coSnap.temporary);
    setOrder(null);
    setReceipt(null);
    setDetailsError('');
    setPayError('');
    setLiveStatus('');
    setView('details');

    lastFocusRef.current = document.activeElement;
    setMountHidden(false);
    document.documentElement.classList.add('co-open');
    rafRef.current = requestAnimationFrame(() => setOpenClass(true));
    if (state.lenis) state.lenis.stop();

    const focusTimer = setTimeout(() => {
      const box = boxRef.current;
      if (!box) return;
      const fields = Array.from(box.querySelectorAll('.co-details input, .co-details select'));
      const firstEmpty = fields.find((el) => !el.value) || box.querySelector('.co-details .co-cta');
      firstEmpty?.focus({ preventScroll: true });
    }, 60);

    return () => clearTimeout(focusTimer);
  }, [coSnap.isOpen, coSnap.sessionId, cancelReorder, setBusyState, setPayCancel, stopPolling]);

  // Reset scroll & focus heading when step view changes while dialog is visible.
  useEffect(() => {
    if (mountHidden) return;
    summaryRef.current?.openItemsFold();
    const h = boxRef.current?.querySelector(`[data-view="${view}"] .co-h`);
    h?.focus({ preventScroll: true });
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [view, mountHidden]);

  // Restore focus on summary +/- button after React commits item re-order / qty update.
  useEffect(() => {
    if (!pendingQtyFocusRef.current) return;
    const focusTarget = pendingQtyFocusRef.current;
    pendingQtyFocusRef.current = null;
    summaryRef.current?.focusQtyButton(focusTarget.id, focusTarget.d);
  }, [lines, order]);

  const closeCheckout = useCallback(() => {
    if (busy.msg || mountHidden) return;
    if (simState) {
      simState.resolve(null);
      setSimState(null);
    }
    paymentRef.current?.stopQr('idle');
    cancelReorder();
    stopPolling();
    payRunRef.current++;
    paymentRef.current?.clearCard();
    leaveUnpaid();
    refreshCatalogue();

    markCheckoutClosed();
    setOpenClass(false);
    document.documentElement.classList.remove('co-open');
    closeTimerRef.current = setTimeout(() => {
      setMountHidden(true);
    }, 350);
    if (state.lenis) state.lenis.start();
    if (lastFocusRef.current && document.contains(lastFocusRef.current)) {
      lastFocusRef.current.focus();
    }
  }, [busy.msg, mountHidden, simState, cancelReorder, stopPolling, leaveUnpaid]);

  const settleSim = useCallback(
    (choice) => {
      setSimState((cur) => {
        if (!cur) return null;
        if (cur.backFocus && boxRef.current?.contains(cur.backFocus)) {
          setTimeout(() => cur.backFocus.focus(), 0);
        }
        setBusyState(choice === null ? '' : 'Confirming your payment…');
        cur.resolve(choice);
        return null;
      });
    },
    [setBusyState]
  );

  // Focus first simulator button when test-mode stand-in opens.
  useEffect(() => {
    if (simState) {
      setTimeout(() => {
        simCardRef.current?.querySelector('[data-sim]')?.focus();
      }, 0);
    }
  }, [simState]);

  const askSim = useCallback(
    (req) => {
      setBusyState('');
      return new Promise((resolve) => {
        setSimState({ req, backFocus: document.activeElement, resolve });
      });
    },
    [setBusyState]
  );

  const startPolling = useCallback(
    (placedOrder, initialReceipt) => {
      stopPolling();
      const check = async () => {
        if (!orderRefLive.current || viewRef.current !== 'done' || !gwRef.current) return;
        let s;
        try {
          s = await gwRef.current.status(orderRefLive.current);
        } catch {
          return;
        }
        if (s.status === 'paid') {
          stopPolling();
          setReceipt({
            ...initialReceipt,
            status: 'paid',
            utr: s.utr || initialReceipt.utr,
            paymentId: s.paymentId || initialReceipt.paymentId
          });
          toast('Payment confirmed. Thank you!');
        } else if (s.status === 'rejected') {
          stopPolling();
          setView('pay');
          setMethod('upi');
          setPayError(
            `We couldn't verify your payment: ${s.reason} Please contact us with order number ${orderRefLive.current.ref}.`
          );
        } else if (s.status === 'cancelled') {
          stopPolling();
          toast('This order was cancelled by TranzLife. Please contact us with your order number.');
        }
      };
      pollCheckRef.current = check;
      pollTimerRef.current = setInterval(check, initialReceipt.status === 'processing' ? PROCESSING_POLL_MS : POLL_MS);
    },
    [stopPolling]
  );

  // st: how it ended ({ status, via, … }); st.order: the order's new totals (cash on delivery changes the delivery charge)
  const handlePlaced = useCallback(
    async (st) => {
      const currentOrder = orderRefLive.current && st.order ? { ...orderRefLive.current, ...st.order } : orderRefLive.current;
      if (!currentOrder) return;
      unpaidRef.current = null;
      const placedOrder = { ...currentOrder, placedAt: currentOrder.placedAt || new Date().toISOString() };
      setOrder(placedOrder);

      try {
        const { account, currentUser } = await import('../../features/account/account-state.js');
        if (account.mode === 'demo' && currentUser()) {
          account.recordOrder(
            {
              ...placedOrder,
              method: st.via,
              utr: st.utr,
              paymentId: st.paymentId,
              brand: st.brand,
              last4: st.last4
            },
            st.status
          );
        }
      } catch { }

      setReceipt(st);
      setView('done');
      document.dispatchEvent(
        new CustomEvent('tl:ordered', {
          detail: {
            ref: placedOrder.ref,
            total: placedOrder.total,
            status: st.status,
            method: st.via,
            temporary: temporaryCart
          }
        })
      );
      // nothing to wait for once paid, or confirmed for cash on delivery
      if (st.status !== 'paid' && st.status !== 'cod') startPolling(placedOrder, st);
    },
    [temporaryCart, startPolling]
  );

  const handleSubmitCustomer = useCallback(
    async ({ customer: c, error }) => {
      if (busy.msg || !gwRef.current) return;
      if (error) {
        setDetailsError(error);
        return;
      }
      setCustomer(c);
      setDetailsError('');
      setBusyState('Creating your order…');
      try {
        const o = await gwRef.current.createOrder({ lines, customer: c, replaces: unpaidRef.current });
        unpaidRef.current = o.ref;
        setBusyState('');
        setOrder(o);
        paymentRef.current?.clearCard();
        paymentRef.current?.stopQr('idle');
        gwRef.current.prepare(o);
        setView('pay');
        setMethod((prev) => (o.methods.includes(prev) ? prev : o.methods[0]));
      } catch (err) {
        setBusyState('');
        setDetailsError(err.message);
      }
    },
    [busy.msg, lines, setBusyState]
  );

  const queueReorder = useCallback(
    (nextLines) => {
      paymentRef.current?.stopQr('idle');
      setPayError('');
      setOrder(null);
      payRunRef.current++;
      setReordering(true);
      clearTimeout(reorderTimerRef.current);
      const run = ++reorderRunRef.current;

      reorderTimerRef.current = setTimeout(async () => {
        let o;
        try {
          o = await gwRef.current.createOrder({
            lines: nextLines,
            customer: customerRef.current,
            replaces: unpaidRef.current
          });
          unpaidRef.current = o.ref;
        } catch (err) {
          if (run !== reorderRunRef.current) return;
          setReordering(false);
          setView('details');
          setDetailsError(`${err.message} Please try again.`);
          return;
        }
        if (run !== reorderRunRef.current || viewRef.current !== 'pay') return;
        setReordering(false);
        const focused = summaryRef.current?.getFocusedQtyTarget();
        if (focused) pendingQtyFocusRef.current = focused;
        setOrder(o);
        paymentRef.current?.clearCard();
        gwRef.current.prepare(o);
        setMethod((prev) => (o.methods.includes(prev) ? prev : o.methods[0]));
      }, REORDER_MS);
    },
    []
  );

  const handleChangeQty = useCallback(
    (id, d) => {
      if (busy.msg || view === 'done') return;
      const line = lines.find((l) => l.id === id);
      if (!line) return;
      const n = line.qty + d;
      if (n > canBuy(id)) {
        const left = canBuy(id);
        toast(
          left < SHIPPING.maxQty
            ? `Only ${left} of ${findProduct(id)?.name || 'this product'} left`
            : `You can order up to ${SHIPPING.maxQty} of each product`
        );
        return;
      }
      if (n < 1 && lines.length === 1) return;
      const next = n < 1 ? lines.filter((l) => l.id !== id) : lines.map((l) => (l.id === id ? { ...l, qty: n } : l));
      let priced;
      try {
        priced = priceOrder(next, shopProducts());
      } catch (err) {
        toast(err.message);
        return;
      }
      pendingQtyFocusRef.current = { id, d };
      setLines(next);
      const name = findProduct(id)?.name || 'The product';
      setLiveStatus(`${n < 1 ? `${name} removed.` : `${name}: ${n}.`} Subtotal ${inr(priced.subtotal)}.`);
      document.dispatchEvent(
        new CustomEvent('tl:qty', { detail: { id, qty: Math.max(0, n), temporary: temporaryCart } })
      );
      if (view === 'pay') queueReorder(next);
    },
    [busy.msg, view, lines, temporaryCart, queueReorder]
  );

  const handleBackToDetails = useCallback(() => {
    cancelReorder();
    leaveUnpaid();
    setOrder(null);
    setView('details');
  }, [cancelReorder, leaveUnpaid]);

  const handleKeyDown = (e) => {
    if (e.key === 'Tab') {
      const layer = simState ? simCardRef.current : panelRef.current;
      if (!layer) return;
      const focusables = Array.from(
        layer.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select,textarea,summary,[tabindex="0"]')
      ).filter((el) => el.tabIndex >= 0 && el.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (simState) return settleSim(null);
    if (payCancelRef.current) return payCancelRef.current();
    closeCheckout();
  };

  let summaryPriced = null;
  if (order) {
    // the Cash on Delivery tab is open (and offered): the summary shows what it costs that way
    const codShown = view === 'pay' && method === 'cod' && order.cod?.available;
    summaryPriced = codShown
      ? { ...order, shipping: order.cod.shipping, total: order.cod.total, deliveryLabel: 'Delivery (cash on delivery)' }
      : order.cod && order.status === 'cod'
        ? { ...order, deliveryLabel: 'Delivery (cash on delivery)' }
        : order;
  } else if (lines.length) {
    // before the order is placed: free from ₹999, otherwise the charge to the PIN code typed (null until there is one)
    try {
      const est = priceOrder(lines, shopProducts());
      const q = quote.state === 'ok' && quote.data?.subtotal === est.subtotal ? quote.data : null;
      summaryPriced =
        est.subtotal >= SHIPPING.freeFrom
          ? { ...est, shipping: 0, total: est.subtotal }
          : q
            ? { ...est, shipping: q.shipping, total: q.total }
            : {
                ...est,
                shipping: null,
                total: est.subtotal,
                deliveryNote:
                  reordering ? 'Updating…' : quote.state === 'loading' ? 'Checking…' : quote.state === 'error' ? 'Not available' : 'Enter your PIN code'
              };
    } catch { }
  }

  const isPay = view === 'pay';
  const isDone = view === 'done';
  const isDemo = gw?.mode === 'demo';
  const stepList = ['details', 'pay', 'done'];
  const atStep = stepList.indexOf(view);

  const dialogClass = [
    'co',
    openClass && 'open',
    isPay && 'co-is-pay',
    isPay && order?.hosted && 'co-is-hosted',
    isDone && 'co-is-done',
    reordering && 'co-reordering'
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      ref={boxRef}
      className={dialogClass}
      id="checkoutDialog"
      hidden={mountHidden}
      role="dialog"
      aria-modal="true"
      aria-labelledby="coTitle"
      onKeyDown={handleKeyDown}
    >
      <div className="co-scrim" onClick={closeCheckout} />
      <div className="co-panel" ref={panelRef}>
        <div className="co-scroll" ref={scrollRef} data-lenis-prevent>
          <header className="co-head" hidden={isDone}>
            <div className="co-title">
              <p className="co-eyebrow">
                {ICONS.lock} Secure checkout
              </p>
              <h3 id="coTitle">Checkout</h3>
            </div>
            <ol className="co-steps" aria-label="Checkout steps">
              {[
                ['details', '1', 'Details'],
                ['pay', '2', 'Payment'],
                ['done', '3', 'Done']
              ].map(([key, num, label], idx) => (
                <li
                  key={key}
                  className={idx === atStep ? 'on' : idx < atStep ? 'past' : undefined}
                  aria-current={idx === atStep ? 'step' : undefined}
                >
                  <span>{num}</span>
                  {label}
                </li>
              ))}
            </ol>
            <button className="x co-x" type="button" aria-label="Close checkout" onClick={closeCheckout}>
              ×
            </button>
          </header>

          <header className="co-done-top" hidden={!isDone}>
            <div className="co-done-brand">
              <span className="co-done-pill" aria-hidden="true">
                {ICONS.check}
              </span>
              <span>Order Confirmation</span>
            </div>
            <button className="x co-x" type="button" aria-label="Close checkout" onClick={closeCheckout}>
              ×
            </button>
          </header>

          {isDemo && (
            <p className="co-test">
              <b>Test mode</b>
              <span>No real money moves. Connect the payment server to take real payments.</span>
            </p>
          )}

          <div className="co-body">
            <div className="co-main">
              <DeliveryStep
                hidden={view !== 'details'}
                sessionId={coSnap.sessionId}
                formError={detailsError}
                onClearError={() => setDetailsError('')}
                onSubmitCustomer={handleSubmitCustomer}
                onPincode={handlePincode}
                quote={quote}
              />

              <PaymentStep
                ref={paymentRef}
                hidden={view !== 'pay'}
                gw={gw}
                order={order}
                method={method}
                onSelectMethod={(m) => {
                  setMethod(m);
                  setPayError('');
                }}
                onBack={handleBackToDetails}
                payError={payError}
                onSetError={setPayError}
                busy={Boolean(busy.msg)}
                setBusy={setBusyState}
                setPayCancel={setPayCancel}
                nextPayRun={() => ++payRunRef.current}
                isCurrentPayRun={(r) => r === payRunRef.current}
                askSim={askSim}
                onPlaced={handlePlaced}
                onOrderUpdate={(o) => {
                  // the customer left the payment window for the page's own UPI / Card tabs (PaymentStep otherWay)
                  setOrder(o);
                  paymentRef.current?.clearCard();
                  gwRef.current?.prepare(o);
                  setMethod((prev) => (o.methods.includes(prev) ? prev : o.methods[0]));
                }}
              />

              <DoneStep
                hidden={view !== 'done'}
                order={order}
                receipt={receipt}
                isDemo={isDemo}
                onClose={closeCheckout}
              />
            </div>

            <CheckoutSummary
              ref={summaryRef}
              priced={summaryPriced}
              orderRefCode={order?.ref}
              customer={order?.customer}
              isDone={isDone}
              busy={Boolean(busy.msg)}
              liveStatus={liveStatus}
              thumbs={thumbs}
              onChangeQty={handleChangeQty}
            />
          </div>
        </div>

        <div className="co-busy" hidden={!busy.msg}>
          <span className="co-spin" aria-hidden="true" />
          <p role="status">{busy.msg}</p>
          <button
            ref={busyCancelBtnRef}
            className="co-link"
            type="button"
            hidden={!hasPayCancel || !busy.cancellable}
            onClick={() => payCancelRef.current?.()}
          >
            Cancel payment
          </button>
        </div>

        <div className="co-sim" hidden={!simState}>
          <div className="co-sim-card" ref={simCardRef} role="dialog" aria-modal="true" aria-labelledby="coSimTitle">
            {simState?.req?.kind === 'card' ? (
              <>
                <p className="co-sim-tag">Test mode · your bank&apos;s page</p>
                <h4 id="coSimTitle">Pay {inr(simState.req.amount)}</h4>
                <ol className="co-sim-steps">
                  <li>
                    <span>
                      The bank of the card ending <b>{simState.req.last4}</b> opens its secure page.
                    </span>
                  </li>
                  <li>
                    <span>
                      The customer enters the <b>OTP</b> the bank sends to their phone.
                    </span>
                  </li>
                  <li>
                    <span>The bank approves, the payment network tells our server, and this page confirms by itself.</span>
                  </li>
                </ol>
                <p className="co-sim-safe">
                  {ICONS.lock}
                  <span>The OTP is typed on the bank&apos;s page, never on this website.</span>
                </p>
                <SimActions amount={simState.req.amount} onSelect={settleSim} />
              </>
            ) : simState?.req ? (
              <>
                <p className="co-sim-tag">Test mode · inside {simState.req.app}</p>
                <h4 id="coSimTitle">Pay {inr(simState.req.amount)}</h4>
                <ol className="co-sim-steps">
                  <li>
                    <span>{simState.req.app} opens on the customer&apos;s phone, with the payment already filled in.</span>
                  </li>
                  <li>
                    <span>
                      {simState.req.app} shows <b>Pay {inr(simState.req.amount)} to TranzLife Biosciences</b>. The
                      customer picks their bank account and enters their <b>UPI PIN in {simState.req.app}</b>.
                    </span>
                  </li>
                  <li>
                    <span>The bank approves, the payment network tells our server, and this page confirms by itself.</span>
                  </li>
                </ol>
                <p className="co-sim-safe">
                  {ICONS.lock}
                  <span>The UPI PIN never reaches this website. Only the customer&apos;s bank checks it.</span>
                </p>
                <SimActions amount={simState.req.amount} onSelect={settleSim} />
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
