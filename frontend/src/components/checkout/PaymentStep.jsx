'use client';
import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import {
  BRAND_NAMES,
  ICONS,
  LOGOS,
  QR_ICONS,
  QrSvg,
  SCAN_WITH,
  TABS
} from './PaymentIcons.jsx';
import { inr } from '../../utils/format.js';
import {
  cardBrand,
  cardLength,
  formatCardNumber,
  formatExpiry,
  isDefaultCard,
  luhn,
  parseExpiry,
  validCvv
} from '../../utils/payment.js';

const DECOY = 'TranzLife Biosciences. Tap Show QR code to get the real one.';
const QR_TEXT = {
  idle: '',
  loading: 'Getting your QR code…',
  expired: 'This QR code has expired. Show a new one to pay.'
};
const QR_MINUTES = 10;
const FRAMED_QR = { width: 674, height: 1644 };

// Step 2 of checkout: UPI (QR on desktop, apps on mobile, or company fallback QR) and Card payments, or Cash on Delivery
// (order.cod: confirmed with its own delivery charge, nothing paid now).
const PaymentStep = forwardRef(function PaymentStep(
  {
    hidden,
    gw,
    order,
    method,
    onSelectMethod,
    onBack,
    payError,
    onSetError,
    busy,
    setBusy,
    setPayCancel,
    nextPayRun,
    isCurrentPayRun,
    askSim,
    onPlaced,
    onOrderUpdate
  },
  ref
) {
  const [qrState, setQrState] = useState('idle');
  const [qrData, setQrData] = useState(null); // { upi, image, framed, whole, label }
  const [qrLeftSec, setQrLeftSec] = useState(0);

  const [cnum, setCnum] = useState('');
  const [cexp, setCexp] = useState('');
  const [ccvv, setCvv] = useState('');
  const [cardErrors, setCardErrors] = useState({});

  const qrPayRef = useRef(null);
  const orderRef = useRef(order);
  orderRef.current = order;
  const hosted = Boolean(order?.hosted);
  const qrTimerRef = useRef(0);
  const ccvvInputRef = useRef(null);

  const upiView =
    !order || !gw
      ? 'qr'
      : order.upiMode === 'company'
        ? 'company'
        : gw.device() === 'desktop'
          ? 'qr'
          : 'apps';

  const endQr = () => {
    qrPayRef.current = null;
    clearInterval(qrTimerRef.current);
    qrTimerRef.current = 0;
  };

  const stopQr = (nextState = 'idle') => {
    if (!qrPayRef.current) {
      if (qrTimerRef.current) {
        endQr();
        setQrState(nextState);
        setQrData(null);
      }
      return;
    }
    const p = qrPayRef.current;
    nextPayRun();
    endQr();
    p.cancel();
    setQrState(nextState);
    setQrData(null);
  };

  const clearCard = () => {
    setCnum('');
    setCexp('');
    setCvv('');
    setCardErrors({});
  };

  useImperativeHandle(ref, () => ({
    stopQr,
    clearCard,
    resetForOrder() {
      stopQr('idle');
      setQrState('idle');
      setQrData(null);
      clearCard();
    }
  }));

  useEffect(() => () => {
    clearInterval(qrTimerRef.current);
    qrPayRef.current?.cancel?.();
    qrPayRef.current = null;
  }, []);

  const startQrTimer = (until) => {
    clearInterval(qrTimerRef.current);
    const tick = () => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setQrLeftSec(left);
      if (left) return;
      if (qrPayRef.current) stopQr('expired');
      else {
        endQr();
        setQrState('expired');
        setQrData(null);
      }
    };
    tick();
    qrTimerRef.current = setInterval(tick, 1000);
  };

  const showQr = () => {
    if (busy || !order || !gw || qrPayRef.current) return;
    onSetError('');
    const run = nextPayRun();
    setQrState('loading');
    const pay = gw.showQr(order, {
      onQr: (q) => {
        if (!isCurrentPayRun(run)) return;
        if (q.expired) {
          stopQr('expired');
          return;
        }
        setQrState('live');
        const label = `UPI QR code: pay ${inr(order.total)} to TranzLife Biosciences`;
        setQrData({
          upi: q.upi || q.uri || null,
          image: q.image || null,
          framed: !!q.framed,
          whole: false,
          label
        });
        startQrTimer(q.expiresAt);
      }
    });
    qrPayRef.current = pay;
    pay.done.then(
      (r) => {
        if (!isCurrentPayRun(run)) return;
        endQr();
        onPlaced({ status: r.status, paymentId: r.paymentId, utr: r.utr, via: 'upi', paidWith: 'UPI · QR code' });
      },
      (err) => {
        if (!isCurrentPayRun(run)) return;
        endQr();
        setQrState('idle');
        setQrData(null);
        if (err.code === 'qr_unavailable') {
          onSetError(
            "We can't show a QR code right now. Please pay by card, or open this page on your phone and pay with your UPI app."
          );
        } else if (err.code !== 'cancelled') {
          onSetError(err.message);
        }
      }
    );
  };

  const revealCompanyQr = () => {
    if (!order?.upi) return;
    setQrState('live');
    setQrData({
      upi: order.upi.uri,
      image: null,
      framed: false,
      whole: false,
      label: `UPI QR code: pay ${inr(order.total)} to ${order.upi.name}`
    });
    startQrTimer(Date.now() + QR_MINUTES * 60000);
  };

  const payUpiApp = (app, btnEl) => {
    if (busy || !order || !gw) return;
    onSetError('');
    const run = nextPayRun();
    // gw.payUpi must run synchronously from tap gesture on mobile devices.
    const pay = gw.payUpi(order, { app: app.id, ask: askSim });
    if (gw.mode === 'live') {
      setPayCancel(pay.cancel);
      setBusy(`Waiting for ${app.name}… Enter your UPI PIN in ${app.name}, then come back here.`, true);
    }
    pay.done.then(
      (r) => {
        if (!isCurrentPayRun(run)) return;
        setPayCancel(null);
        setBusy('');
        onPlaced({ status: r.status, paymentId: r.paymentId, utr: r.utr, via: 'upi', paidWith: `UPI · ${app.name}` });
      },
      (err) => {
        if (!isCurrentPayRun(run)) return;
        setPayCancel(null);
        setBusy('');
        if (err.code !== 'cancelled') onSetError(err.message);
        btnEl?.focus({ preventScroll: true });
      }
    );
  };

  const payCard = (e) => {
    e.preventDefault();
    if (busy || !order || !gw) return;
    const number = cnum.replace(/\D/g, '');
    const brand = cardBrand(number);
    const exp = parseExpiry(cexp.trim());
    const cvvVal = ccvv.trim();
    const errors = {};
    if (number.length !== cardLength(number)) {
      errors.cnum = `Enter all ${cardLength(number)} digits of your card number.`;
    } else if (!luhn(number)) {
      errors.cnum = 'Enter a valid card number.';
    }
    if (!exp) errors.cexp = 'Enter a valid expiry date (MM/YY) that has not passed.';
    if (!validCvv(cvvVal, brand)) {
      errors.ccvv = brand === 'amex' ? 'Enter the 4-digit CVV.' : 'Enter the 3-digit CVV.';
    }
    setCardErrors(errors);
    const firstErr = Object.keys(errors)[0];
    if (firstErr) {
      onSetError('');
      document.getElementById(`co-${firstErr}`)?.focus();
      return;
    }

    onSetError('');
    const run = nextPayRun();
    const card = { number, name: order.customer.name, month: exp.month, year: exp.year, cvv: cvvVal };
    // gw.payCard must run synchronously inside submit so bank 3DS window opens cleanly.
    const pay = gw.payCard(order, { card, ask: askSim });
    setCvv(''); // never retain CVV on screen
    if (isDefaultCard(card)) {
      setBusy('Processing your payment…');
    } else if (gw.mode === 'live') {
      setPayCancel(pay.cancel);
      setBusy('Waiting for your bank… Complete the OTP check in the window that opened.', true);
    }

    const label = `${BRAND_NAMES[brand] || 'Card'} •••• ${number.slice(-4)}`;
    pay.done.then(
      (r) => {
        if (!isCurrentPayRun(run)) return;
        setPayCancel(null);
        setBusy('');
        clearCard();
        onPlaced({
          status: r.status,
          paymentId: r.paymentId,
          utr: null,
          via: 'card',
          paidWith: `Card · ${label}`,
          brand,
          last4: number.slice(-4)
        });
      },
      (err) => {
        if (!isCurrentPayRun(run)) return;
        setPayCancel(null);
        setBusy('');
        if (err.code === 'cancelled') return;
        onSetError(err.message);
        ccvvInputRef.current?.focus({ preventScroll: true });
      }
    );
  };

  // --- The checkout window (order.hosted): one Pay button opens the payment gateway's own window over this page, where
  // the customer picks UPI, card (the bank's OTP step is inside it) or net banking. gw.payHosted runs straight from the tap.
  const payHosted = () => {
    if (busy || !order?.hosted) return;
    onSetError('');
    const run = nextPayRun();
    const pay = gw.payHosted(order, {
      onWaiting: () => {
        if (isCurrentPayRun(run)) setBusy('Confirming your payment with your bank…');
      }
    });
    setPayCancel(pay.cancel);
    setBusy('Complete your payment in the window that opened…', true);
    pay.done.then(
      (r) => {
        if (!isCurrentPayRun(run)) return;
        setPayCancel(null);
        setBusy('');
        onPlaced({ status: r.status, paymentId: r.paymentId || null, utr: null, via: 'online', paidWith: 'Online payment' });
      },
      (err) => {
        if (!isCurrentPayRun(run)) return;
        setPayCancel(null);
        setBusy('');
        if (err.code === 'cancelled') return;
        if (err.code === 'unavailable') return otherWay('unavailable');
        onSetError(err.message);
      }
    );
  };

  // The customer chose "Pay another way", or the window could not open (why 'unavailable'): the page's own UPI and Card
  // tabs take over. If the payment had just arrived, the order is paid after all.
  const otherWay = async (why) => {
    const was = orderRef.current;
    if (!was?.hosted) return;
    onSetError('');
    nextPayRun();
    setBusy('One moment…');
    try {
      const o = await gw.otherWay(was, why);
      if (orderRef.current !== was) return setBusy('');
      setBusy('');
      onOrderUpdate({ ...was, ...o, hosted: null, upiMode: o.upiQr ? 'gateway' : 'company' });
      if (why === 'unavailable') {
        onSetError("We couldn't open the payment window here, so you can pay with UPI or a card below instead.");
      }
    } catch (err) {
      setBusy('');
      if (err.code === 'paid') {
        try {
          const st = await gw.status(was);
          if (st.status === 'paid') {
            return onPlaced({ status: 'paid', paymentId: st.paymentId || null, utr: null, via: 'online', paidWith: 'Online payment' });
          }
        } catch { }
      }
      onSetError(err.message);
    }
  };

  // --- Cash on delivery (order.cod.available): the server confirms the order with the COD delivery charge; nothing is
  // paid now. A payment that had just arrived wins: the order is paid instead.
  const placeCod = async () => {
    const was = orderRef.current;
    if (busy || !was?.cod?.available) return;
    onSetError('');
    nextPayRun();
    setBusy('Placing your order…');
    try {
      const r = await gw.chooseCod(was);
      setBusy('');
      onPlaced({
        status: 'cod', paymentId: null, utr: null, via: 'cod', paidWith: 'Cash on delivery',
        order: { status: 'cod', subtotal: r.subtotal, shipping: r.shipping, total: r.total }
      });
    } catch (err) {
      setBusy('');
      if (err.code === 'paid') {
        try {
          const st = await gw.status(was);
          if (st.status === 'paid') {
            return onPlaced({ status: 'paid', paymentId: st.paymentId || null, utr: null, via: 'online', paidWith: 'Online payment' });
          }
        } catch { }
      }
      onSetError(err.message);
    }
  };
  const cod = order?.cod || null;
  const codPicked = method === 'cod' && !!cod;

  const methods = gw?.methods || ['upi', 'card'];
  const shownMethods = order ? methods.filter((m) => order.methods.includes(m)) : methods;

  const handleMethodKeyDown = (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    if (!shownMethods.length) return;
    const i = shownMethods.indexOf(method);
    const nextIdx =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? shownMethods.length - 1
          : (i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + shownMethods.length) % shownMethods.length;
    const next = shownMethods[nextIdx];
    onSelectMethod(next);
    document.getElementById(`coTab-${next}`)?.focus();
  };

  const amtText = order ? inr(order.total) : '';
  const isCompany = upiView === 'company';
  const brandLabel = BRAND_NAMES[cardBrand(cnum)] || '';
  const qrBoxClass = [
    'co-qrbox',
    qrState === 'live' && qrData?.image && (qrData.framed ? 'is-framed' : 'is-picture'),
    qrState === 'live' && qrData?.framed && qrData?.whole && 'is-framed-whole'
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="co-view co-pay" data-view="pay" hidden={hidden}>
      <div className="co-pay-head">
        <h4 className="co-h" tabIndex={-1}>
          How would you like to pay?
        </h4>
        <button
          className="co-link co-pay-back"
          type="button"
          onClick={() => {
            stopQr('idle');
            onBack();
          }}
        >
          {ICONS.back}
          <span>Change address</span>
        </button>
      </div>

      <p className="co-reorder" role="status">
        <span className="co-spin" aria-hidden="true" />
        <span>Updating your order for the new amount…</span>
      </p>

      <div className="co-paybox">
        <div
          className="co-methods"
          role="tablist"
          aria-label="Payment method"
          aria-orientation="vertical"
          onKeyDown={handleMethodKeyDown}
        >
          {methods.map((m) => {
            const visible = !order || order.methods.includes(m);
            const selected = method === m;
            return (
              <button
                key={m}
                className="co-method"
                type="button"
                role="tab"
                id={`coTab-${m}`}
                aria-controls={`coPane-${m}`}
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                hidden={!visible}
                onClick={() => {
                  if (m !== 'upi') stopQr('idle');
                  onSelectMethod(m);
                }}
              >
                <span className="co-method-ic">{ICONS[m]}</span>
                <span>
                  <b>{TABS[m].label}</b>
                  <small>{TABS[m].sub}</small>
                </span>
              </button>
            );
          })}
        </div>

        <div className="co-panes">
          <p className="co-err" role="alert" hidden={!payError}>
            {payError}
          </p>

          <div
            className="co-pane"
            id="coPane-upi"
            role="tabpanel"
            aria-labelledby="coTab-upi"
            data-pane="upi"
            hidden={hosted || method !== 'upi'}
          >
            {upiView === 'apps' ? (
              <>
                <div className="co-pane-head">
                  <h5 className="co-pane-h">Pay with a UPI app</h5>
                  <img className="co-upi-mark" src={LOGOS.upi} alt="UPI" width="74" height="26" />
                </div>
                <p className="co-amt-line">
                  Amount <b data-amt>{amtText}</b>
                </p>
                <div className="co-apps">
                  {(gw?.upiApps() || []).map((a) => (
                    <button
                      key={a.id}
                      className="co-app"
                      type="button"
                      data-app={a.id}
                      onClick={(e) => payUpiApp(a, e.currentTarget)}
                    >
                      {LOGOS[a.id] ? (
                        <>
                          <img src={LOGOS[a.id]} alt="" />
                          <b className="sr">Pay with {a.name}</b>
                        </>
                      ) : (
                        <>
                          <span className="co-app-any">{ICONS.phone}</span>
                          <b>
                            <span className="sr">Pay with </span>
                            {a.name}
                          </b>
                        </>
                      )}
                      <i aria-hidden="true">→</i>
                    </button>
                  ))}
                </div>
                <p className="co-note">
                  {ICONS.lock}
                  <span>
                    Your UPI app opens with the amount filled in. Enter your UPI PIN there, then come back here: your
                    order confirms by itself. We never ask for your UPI PIN on this website.
                  </span>
                </p>
                {gw?.mode === 'demo' && (
                  <p className="co-note co-test-note">
                    <b>Test mode</b>
                    <span>A test screen shows what happens in the UPI app and lets you pick the outcome.</span>
                  </p>
                )}
              </>
            ) : (
              <>
                <h5 className="co-pane-h co-pane-center">Scan QR and Pay</h5>
                <div className="co-qrcard" data-qr-state={qrState}>
                  <p className="co-qr-amt">
                    <small>AMOUNT</small>
                    <b data-amt>{amtText}</b>
                  </p>
                  <div className={qrBoxClass}>
                    <div className="co-qr-img" aria-hidden={qrState !== 'live' ? true : undefined}>
                      {qrState === 'live' && qrData ? (
                        qrData.upi ? (
                          <QrSvg text={qrData.upi} label={qrData.label} />
                        ) : (
                          <img
                            src={qrData.image}
                            alt={qrData.label}
                            decoding="async"
                            onLoad={(e) => {
                              if (
                                qrData.framed &&
                                (e.currentTarget.naturalWidth !== FRAMED_QR.width ||
                                  e.currentTarget.naturalHeight !== FRAMED_QR.height)
                              ) {
                                setQrData((prev) => (prev ? { ...prev, whole: true } : prev));
                              }
                            }}
                          />
                        )
                      ) : (
                        <QrSvg text={DECOY} />
                      )}
                    </div>
                    <div className="co-qr-cover">
                      <button
                        className="co-qr-show"
                        type="button"
                        onClick={() => (isCompany ? revealCompanyQr() : showQr())}
                      >
                        {qrState === 'expired' ? 'Show new QR code' : 'Show QR code'}
                      </button>
                      <span className="co-spin" aria-hidden="true" />
                    </div>
                  </div>
                  <p className="co-qr-msg" data-qr-msg aria-live="polite">
                    {qrState === 'live' ? (
                      <>
                        <span className="co-dot" aria-hidden="true" />
                        <span>Waiting for your payment</span>
                        <span className="co-qr-left" aria-hidden="true">
                          {' '}
                          · <b>{`${Math.floor(qrLeftSec / 60)}:${String(qrLeftSec % 60).padStart(2, '0')}`}</b> left
                        </span>
                      </>
                    ) : (
                      QR_TEXT[qrState]
                    )}
                  </p>
                  <ul className="co-logos co-logos-clean">
                    {SCAN_WITH.map(([k, name]) => (
                      <li key={k} title={name} aria-label={name}>
                        {QR_ICONS[k]}
                      </li>
                    ))}
                  </ul>
                  <p className="co-qr-any">or any other UPI app</p>
                </div>

                {gw?.mode === 'demo' && !isCompany && (
                  <div className="co-note co-test-note co-qr-test" hidden={qrState !== 'live'}>
                    <b>Test mode</b>
                    <span>Play the customer&apos;s phone:</span>
                    <button
                      className="co-link"
                      type="button"
                      onClick={() => {
                        setQrState('live');
                        qrPayRef.current?.simulate?.('paid');
                      }}
                    >
                      Customer scans and pays
                    </button>
                    <button
                      className="co-link"
                      type="button"
                      onClick={() => qrPayRef.current?.simulate?.('declined')}
                    >
                      Bank declines
                    </button>
                  </div>
                )}

                {!isCompany && gw?.mode === 'live' && order?.testPayments && (
                  <p className="co-note co-test-note">
                    <b>Test mode</b>
                    <span>
                      This QR code is for testing only. Don&apos;t scan it with a real UPI app; test with a test card
                      instead.
                    </span>
                  </p>
                )}

                <p className="co-qr-guard">
                  {isCompany
                    ? 'Open any UPI app, scan this code and pay.'
                    : 'Do not hit back or close this screen until the transaction is complete'}
                </p>
              </>
            )}
          </div>

          {methods.includes('card') && (
            <form
              className="co-pane co-card"
              id="coPane-card"
              role="tabpanel"
              aria-labelledby="coTab-card"
              data-pane="card"
              noValidate
              hidden={hosted || method !== 'card'}
              onSubmit={payCard}
            >
              <div className="co-cardbox">
                <div className="field">
                  <label htmlFor="co-cnum">Card Number</label>
                  <div className="co-cin co-cin-num">
                    <input
                      id="co-cnum"
                      name="cnum"
                      inputMode="numeric"
                      autoComplete="cc-number"
                      placeholder="XXXX XXXX XXXX XXXX"
                      maxLength={19}
                      aria-describedby="co-cnum-err"
                      aria-invalid={cardErrors.cnum ? 'true' : 'false'}
                      value={cnum}
                      onChange={(e) => {
                        setCnum(formatCardNumber(e.target.value));
                        setCardErrors((prev) => ({ ...prev, cnum: '' }));
                      }}
                    />
                    <span className="co-brand" data-brand aria-live="polite">
                      {brandLabel}
                    </span>
                    <span className="co-cin-ic" aria-hidden="true">
                      {ICONS.cardChip}
                    </span>
                  </div>
                  <small className="co-ferr" id="co-cnum-err">
                    {cardErrors.cnum || ''}
                  </small>
                </div>

                <div className="co-card-row">
                  <div className="field">
                    <label htmlFor="co-cexp">Valid Thru</label>
                    <div className="co-cin">
                      <input
                        id="co-cexp"
                        name="cexp"
                        inputMode="numeric"
                        autoComplete="cc-exp"
                        placeholder="MM / YY"
                        maxLength={5}
                        aria-describedby="co-cexp-err"
                        aria-invalid={cardErrors.cexp ? 'true' : 'false'}
                        value={cexp}
                        onChange={(e) => {
                          const back = e.nativeEvent?.inputType === 'deleteContentBackward';
                          setCexp(back ? e.target.value : formatExpiry(e.target.value));
                          setCardErrors((prev) => ({ ...prev, cexp: '' }));
                        }}
                      />
                    </div>
                    <small className="co-ferr" id="co-cexp-err">
                      {cardErrors.cexp || ''}
                    </small>
                  </div>

                  <div className="field">
                    <label htmlFor="co-ccvv">CVV</label>
                    <div className="co-cin">
                      <input
                        id="co-ccvv"
                        ref={ccvvInputRef}
                        name="ccvv"
                        type="password"
                        inputMode="numeric"
                        autoComplete="cc-csc"
                        placeholder="CVV"
                        maxLength={4}
                        aria-describedby="co-ccvv-err"
                        aria-invalid={cardErrors.ccvv ? 'true' : 'false'}
                        value={ccvv}
                        onChange={(e) => {
                          setCvv(e.target.value.replace(/\D/g, ''));
                          setCardErrors((prev) => ({ ...prev, ccvv: '' }));
                        }}
                      />
                      <span
                        className="co-cin-ic co-cvv-help"
                        title="The 3-digit number on the back of your card (4 digits on the front for Amex)"
                        aria-hidden="true"
                      >
                        {ICONS.help}
                      </span>
                    </div>
                    <small className="co-ferr" id="co-ccvv-err">
                      {cardErrors.ccvv || ''}
                    </small>
                  </div>
                </div>

                <button className="co-paybtn" type="submit">
                  Pay <span data-amt>{amtText}</span>
                </button>
              </div>
              <p className="co-card-note">
                <b>Note:</b> Please ensure your card can be used for online transactions. Your card details are encrypted
                and sent securely to your bank; TranzLife never stores them.
              </p>
              {gw?.mode === 'demo' && (
                <p className="co-note co-test-note">
                  <b>Test mode</b>
                  <span>Use a test number such as 4111 1111 1111 1111 with any future expiry.</span>
                </p>
              )}
            </form>
          )}

          <div className="co-pane co-hosted" id="coPane-hosted" data-pane="hosted" hidden={!hosted || codPicked}>
            <span className="co-hosted-ic" aria-hidden="true">
              {ICONS.lock}
            </span>
            <h5 className="co-pane-h">
              Pay <span data-amt>{amtText}</span> securely
            </h5>
            <p className="co-pane-sub">
              Choose UPI, a debit or credit card, or net banking in the payment window. Your bank may ask for an OTP to
              confirm.
            </p>
            <button className="btn-cream co-cta" type="button" onClick={payHosted}>
              <span>
                Pay <b data-amt>{amtText}</b>
              </span>
              <i aria-hidden="true">→</i>
            </button>
            <p className="co-hosted-safe">
              {ICONS.lock}
              <span>Your card details and UPI PIN go straight to the secure payment window, never to this website.</span>
            </p>
            <button className="co-link" type="button" onClick={() => { if (!busy) otherWay('choice'); }}>
              Pay another way
            </button>
            {cod && (
              <button className="co-link co-cod-switch" type="button" onClick={() => { if (!busy) onSelectMethod('cod'); }}>
                {ICONS.cod}
                <span>Cash on delivery instead</span>
              </button>
            )}
          </div>

          {cod && (
            <div
              className="co-pane co-cod"
              id="coPane-cod"
              role="tabpanel"
              aria-labelledby="coTab-cod"
              data-pane="cod"
              hidden={!codPicked}
            >
              <span className="co-hosted-ic" aria-hidden="true">
                {ICONS.cod}
              </span>
              {cod.available ? (
                <>
                  <h5 className="co-pane-h">
                    Pay <span>{inr(cod.total)}</span> when it arrives
                  </h5>
                  <p className="co-pane-sub">
                    Pay the delivery partner in cash or by UPI at your door. The delivery charge for cash on delivery is{' '}
                    <b>{cod.shipping ? inr(cod.shipping) : 'free'}</b>
                    {cod.extra > 0 ? ` (${inr(cod.extra)} more than paying online now).` : '.'}
                  </p>
                  <button className="btn-cream co-cta" type="button" onClick={placeCod}>
                    <span>
                      Place order · pay <b>{inr(cod.total)}</b> on delivery
                    </span>
                    <i aria-hidden="true">→</i>
                  </button>
                </>
              ) : (
                <>
                  <h5 className="co-pane-h">Cash on delivery is not available</h5>
                  <p className="co-pane-sub">{cod.reason}</p>
                </>
              )}
              {hosted && (
                <button className="co-link" type="button" onClick={() => { if (!busy) onSelectMethod('upi'); }}>
                  Pay online instead
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
});

export default PaymentStep;
