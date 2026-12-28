'use client';
import { Fragment, useCallback, useEffect, useId, useRef, useState } from 'react';
import { cart } from '../../site/state.js';
import { loadSavedCart } from '../../features/cart/cart.js';
import { loadCatalogue } from '../../features/products/catalogue.js';
import {
  QUICK_ITEMS,
  TEASER_HINTS,
  WELCOME_TEXT,
  currentBagContext,
  currentPageContext,
  loadSavedHistory,
  normaliseFollowUps,
  normaliseSavedProducts,
  saveHistory,
  seedShotThumbs,
  sendChatTurn
} from '../../features/chat/chat-helpers.js';
import ChatRichText from './ChatRichText.jsx';
import ChatProductCards from './ChatProductCards.jsx';
import ChatSupportCard from './ChatSupportCard.jsx';

function ChatBubbleSvg({ className = '', showGlow = true }) {
  const gradId = useId();
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      {showGlow ? (
        <>
          <defs>
            <radialGradient id={gradId} cx="50%" cy="46%" r="54%">
              <stop offset="0%" stopColor="#edf5e3" />
              <stop offset="68%" stopColor="#dceac8" />
              <stop offset="100%" stopColor="#cfe2b8" />
            </radialGradient>
          </defs>
          <circle cx="32" cy="32" r="22.5" fill={`url(#${gradId})`} />
          <circle cx="19" cy="19.5" r="1.1" fill="#e3a21a" opacity="0.82" />
          <circle cx="46.2" cy="21" r="0.95" fill="#6f9e4c" opacity="0.6" />
          <circle cx="20.2" cy="44.8" r="0.9" fill="#6f9e4c" opacity="0.48" />
        </>
      ) : null}
      {/* Robot speech-bubble emblem in TranzLife forest green */}
      <g fill="#24502a">
        <circle cx="32" cy="14.2" r="2.7" />
        <rect x="30.8" y="16" width="2.4" height="7" rx="1.2" />
        <rect x="12.6" y="29" width="4" height="10" rx="2" />
        <rect x="47.4" y="29" width="4" height="10" rx="2" />
        <rect x="16.4" y="22.2" width="31.2" height="22.4" rx="7.8" />
        <path d="M39.4 43.2 42.4 48.8C38.6 47.7 36.1 45.7 34.4 43.4Z" />
      </g>
      {/* Inner face screen & friendly expression */}
      <rect x="20.6" y="26.2" width="22.8" height="14.4" rx="4.8" fill="#f7faf2" />
      <circle cx="27.2" cy="32.2" r="2.25" fill="#24502a" />
      <circle cx="36.8" cy="32.2" r="2.25" fill="#24502a" />
      <path d="M29.8 36.4 Q32 38.1 34.2 36.4" fill="none" stroke="#24502a" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

function QuickIcon({ name }) {
  if (name === 'sparkle') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3l1.9 4.7L19 9.5l-4 3.4 1.2 5.1-4.2-2.7L7.8 18 9 12.9 5 9.5l5.1-1.8L12 3z" />
      </svg>
    );
  }
  if (name === 'bars') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 20V10M6 20V4M18 20v-6" />
      </svg>
    );
  }
  if (name === 'truck') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" />
        <circle cx="7.5" cy="18" r="1.7" />
        <circle cx="17.5" cy="18" r="1.7" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4z" />
    </svg>
  );
}

function TeaserText({ idx }) {
  const item = TEASER_HINTS[idx % TEASER_HINTS.length];
  if (!Array.isArray(item)) return <>{item}</>;
  if (item.length === 3) {
    return (
      <>
        {item[0]}
        <strong>{item[1]}</strong>
        {item[2]}
      </>
    );
  }
  return (
    <>
      <strong>{item[0]}</strong>
      {item[1] || ''}
    </>
  );
}

export default function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [history, setHistory] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [streamText, setStreamText] = useState('');
  const [teaserVisible, setTeaserVisible] = useState(false);
  const [teaserSwapping, setTeaserSwapping] = useState(false);
  const [teaserDismissed, setTeaserDismissed] = useState(false);
  const [teaserRested, setTeaserRested] = useState(false);
  const [hintIdx, setHintIdx] = useState(0);

  const fabRef = useRef(null);
  const inputRef = useRef(null);
  const msgsRef = useRef(null);
  const lastAnchorRef = useRef(null);
  const autoFollowRef = useRef(true);
  const busyRef = useRef(false);
  const historyRef = useRef([]);
  const hintTimerRef = useRef(0);
  const swapTimerRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    seedShotThumbs();
    if (!cart.size) loadSavedCart();
    loadCatalogue();

    const saved = loadSavedHistory();
    historyRef.current = saved;
    setHistory(saved);

    try {
      sessionStorage.removeItem('tl.chat.teaser.off');
    } catch { /* ignore */ }

    const reduceMotion = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) setTeaserVisible(true);

    return () => {
      mountedRef.current = false;
      clearTimeout(hintTimerRef.current);
      clearTimeout(swapTimerRef.current);
    };
  }, []);

  // Teaser hint show & rotation lifecycle
  useEffect(() => {
    clearTimeout(hintTimerRef.current);
    clearTimeout(swapTimerRef.current);
    const reduceMotion = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (isOpen || teaserDismissed || teaserRested) {
      setTeaserVisible(false);
      setTeaserSwapping(false);
      return;
    }
    if (reduceMotion) {
      setTeaserVisible(true);
      return;
    }

    if (!teaserVisible) {
      hintTimerRef.current = setTimeout(() => {
        if (!mountedRef.current) return;
        setTeaserVisible(true);
        if (TEASER_HINTS.length > 1) {
          hintTimerRef.current = setTimeout(() => {
            if (!mountedRef.current) return;
            setTeaserSwapping(true);
            swapTimerRef.current = setTimeout(() => {
              if (!mountedRef.current) return;
              setHintIdx(i => (i + 1) % TEASER_HINTS.length);
              setTeaserSwapping(false);
            }, 220);
          }, 4600);
        }
      }, historyRef.current.length ? 1200 : 700);
    } else if (TEASER_HINTS.length > 1) {
      hintTimerRef.current = setTimeout(() => {
        if (!mountedRef.current) return;
        setTeaserSwapping(true);
        swapTimerRef.current = setTimeout(() => {
          if (!mountedRef.current) return;
          setHintIdx(i => (i + 1) % TEASER_HINTS.length);
          setTeaserSwapping(false);
        }, 220);
      }, 4600);
    }

    return () => {
      clearTimeout(hintTimerRef.current);
      clearTimeout(swapTimerRef.current);
    };
  }, [isOpen, teaserDismissed, teaserRested, teaserVisible, hintIdx]);

  // On phones and tablets the bubble sits over the page's own buttons, so it says its piece for a while and then rests
  // (the bot button stays). Not remembered: it shows again on the next page.
  useEffect(() => {
    if (!teaserVisible || teaserRested) return undefined;
    if (!window.matchMedia?.('(max-width: 1100px), (pointer: coarse)').matches) return undefined;
    const t = setTimeout(() => { if (mountedRef.current) setTeaserRested(true); }, 10000);
    return () => clearTimeout(t);
  }, [teaserVisible, teaserRested]);

  // Escape closes open drawer
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = e => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        fabRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  // Sync open class on <html> for mobile full-screen scroll lock and FAB hiding
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    document.documentElement.classList.toggle('tl-chat-open', isOpen);
    return () => {
      document.documentElement.classList.remove('tl-chat-open');
    };
  }, [isOpen]);

  // Focus composer shortly after opening on desktop (avoid popping mobile virtual keyboard unasked)
  useEffect(() => {
    if (!isOpen) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 600px), (pointer: coarse)').matches) return;
    const id = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 40);
    return () => clearTimeout(id);
  }, [isOpen]);

  const syncTurnScroll = useCallback(() => {
    const msgs = msgsRef.current;
    const anchor = lastAnchorRef.current;
    if (!msgs || !anchor || !msgs.contains(anchor)) return;
    const maxScroll = Math.max(0, msgs.scrollHeight - msgs.clientHeight);
    const maxAnchorTop = Math.max(0, anchor.offsetTop - 12);
    msgs.scrollTop = Math.min(maxAnchorTop, maxScroll);
  }, []);

  useEffect(() => {
    if (autoFollowRef.current) syncTurnScroll();
  }, [history, streamText, busy, syncTurnScroll]);

  const ask = useCallback(async (rawText) => {
    const text = String(rawText || '').trim();
    if (!text || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setStreamText('');
    autoFollowRef.current = true;

    const nextWithUser = [...historyRef.current, { role: 'user', content: text }];
    historyRef.current = nextWithUser;
    setHistory(nextWithUser);
    saveHistory(nextWithUser);

    const msgsEl = msgsRef.current;
    const stopAutoFollow = () => { autoFollowRef.current = false; };
    if (msgsEl) {
      msgsEl.addEventListener('wheel', stopAutoFollow, { passive: true, once: true });
      msgsEl.addEventListener('touchstart', stopAutoFollow, { passive: true, once: true });
      msgsEl.addEventListener('pointerdown', stopAutoFollow, { passive: true, once: true });
    }

    try {
      // error notices shown in the chat ("assistant unavailable"…) are not the assistant's words: don't send them to Gemini
      const wireMessages = nextWithUser.filter(m => !m.transient).map(({ role, content }) => ({ role, content }));
      const context = { page: currentPageContext(), bag: currentBagContext() };
      const { ok, data } = await sendChatTurn({
        messages: wireMessages,
        context,
        onDeltaText: partial => {
          if (mountedRef.current) setStreamText(partial);
        }
      });
      if (!mountedRef.current) return;

      if (data?.reply) {
        const cards = normaliseSavedProducts(data.products);
        const followUps = normaliseFollowUps(data.followUps);
        const supportOffer = data.supportOffer && typeof data.supportOffer === 'object' ? data.supportOffer : null;
        const assistantMsg = {
          role: 'assistant',
          content: data.reply,
          ...(cards.length ? { products: cards } : {}),
          ...(followUps.length ? { followUps } : {}),
          ...(supportOffer ? { supportOffer } : {})
        };
        const updated = [...historyRef.current, assistantMsg];
        historyRef.current = updated;
        setHistory(updated);
        saveHistory(updated);
      } else {
        const errText = (!ok && data?.error)
          || data?.error
          || 'Our assistant is offline right now. Call 9150394442 or email info@tranzlife.in and we’ll help you.';
        const updated = [...historyRef.current, { role: 'assistant', content: errText, transient: true }];
        historyRef.current = updated;
        setHistory(updated);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      const errText = err?.message || 'Couldn’t connect. Check your internet and try again, or call 9150394442.';
      const updated = [...historyRef.current, { role: 'assistant', content: errText, transient: true }];
      historyRef.current = updated;
      setHistory(updated);
    } finally {
      if (msgsEl) {
        msgsEl.removeEventListener('wheel', stopAutoFollow);
        msgsEl.removeEventListener('touchstart', stopAutoFollow);
        msgsEl.removeEventListener('pointerdown', stopAutoFollow);
      }
      if (mountedRef.current) {
        setStreamText('');
        busyRef.current = false;
        setBusy(false);
        const touch = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 600px), (pointer: coarse)').matches;
        if (isOpen && !touch) inputRef.current?.focus({ preventScroll: true });
      } else {
        busyRef.current = false;
      }
    }
  }, [isOpen]);

  function handleReset() {
    if (busyRef.current) return;
    historyRef.current = [];
    setHistory([]);
    saveHistory([]);
    inputRef.current?.focus();
  }

  function handleSupportSent(idx, submittedText) {
    const next = historyRef.current.map((m, i) => (
      i === idx && m.supportOffer
        ? { ...m, supportOffer: { ...m.supportOffer, submittedText } }
        : m
    ));
    historyRef.current = next;
    setHistory(next);
    saveHistory(next.filter(m => !m.transient));
  }

  function handleSubmit(e) {
    e.preventDefault();
    const text = inputValue.trim();
    if (!text || busyRef.current) return;
    setInputValue('');
    ask(text);
  }

  // Index of last user message (or 0) used as scroll anchor
  let anchorIndex = -1;
  history.forEach((m, i) => {
    if (m.role === 'user' || anchorIndex === -1) anchorIndex = i;
  });

  const lastMessage = history.length ? history[history.length - 1] : null;
  const visibleFollowUps = !busy && lastMessage?.role === 'assistant'
    ? normaliseFollowUps(lastMessage.followUps)
    : [];

  return (
    <div id="tlChatRoot" className="tl-chat-root">
      <div
        id="tlChatTeaser"
        className={`tl-chat-teaser${teaserVisible && !isOpen && !teaserDismissed ? ' show' : ''}`}
        role="dialog"
        aria-label="Chat with TranzLife Care"
        hidden={isOpen || teaserDismissed}
      >
        <button
          id="tlChatTeaserBody"
          type="button"
          className="tl-chat-teaser-body"
          aria-label="Open TranzLife Care"
          onClick={() => setIsOpen(true)}
        >
          <span className={`tl-chat-teaser-sub${teaserSwapping ? ' is-swapping' : ''}`}>
            <TeaserText idx={hintIdx} />
          </span>
        </button>
        <button
          id="tlChatTeaserClose"
          type="button"
          className="tl-chat-teaser-x"
          aria-label="Dismiss assistant tip"
          onClick={e => {
            e.stopPropagation();
            setTeaserDismissed(true);
            setTeaserVisible(false);
          }}
        >
          ×
        </button>
        <span className="tl-chat-teaser-tail" aria-hidden="true" />
      </div>

      <button
        ref={fabRef}
        id="tlChatFab"
        type="button"
        className="tl-chat-fab"
        aria-label={isOpen ? 'Close TranzLife Care' : 'Open TranzLife Care'}
        title="Chat with TranzLife Care"
        aria-expanded={isOpen ? 'true' : 'false'}
        aria-controls="tlChatBox"
        onClick={() => setIsOpen(v => !v)}
      >
        <ChatBubbleSvg className="tl-chat-fab-icon" />
        <svg className="tl-chat-fab-x" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 6 6 18M6 6l12 12" />
        </svg>
      </button>

      <section
        id="tlChatBox"
        className={`tl-chat-box${isOpen ? ' open' : ''}`}
        role="dialog"
        aria-label="TranzLife Care chat"
        aria-hidden={isOpen ? 'false' : 'true'}
        data-lenis-prevent=""
      >
        <header className="tl-chat-head">
          <div className="tl-chat-brand">
            <div className="tl-chat-title">
              <span className="tl-chat-sub">TranzLife Care</span>
            </div>
          </div>
          <div className="tl-chat-head-acts">
            <button
              type="button"
              className="tl-chat-icon-btn"
              data-chat-clear=""
              aria-label="Start a new chat"
              title="Start a new chat"
              onClick={handleReset}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                <path d="M3 3v5h5" />
              </svg>
            </button>
            <button
              type="button"
              className="tl-chat-icon-btn tl-chat-close"
              data-chat-close=""
              aria-label="Close chat"
              onClick={() => {
                setIsOpen(false);
                fabRef.current?.focus();
              }}
            >
              ×
            </button>
          </div>
        </header>

        <div
          ref={msgsRef}
          id="tlChatMsgs"
          className="tl-chat-msgs"
          aria-live="polite"
          tabIndex={0}
          data-lenis-prevent=""
        >
          {!history.length && !busy ? (
            <div className="tl-chat-welcome">
              <div className="tl-chat-intro">
                <div className="tl-chat-intro-head">
                  <span className="tl-chat-intro-mark" aria-hidden="true">
                    <ChatBubbleSvg className="tl-chat-intro-icon" showGlow={false} />
                  </span>
                  <b>What’s on your mind today?</b>
                </div>
                <p className="tl-chat-intro-sub">{WELCOME_TEXT}</p>
              </div>
              <div className="tl-chat-quick">
                <div className="tl-chat-quick-label">Try asking</div>
                <div className="tl-chat-chips">
                  {QUICK_ITEMS.map(item => (
                    <button
                      key={item.label}
                      type="button"
                      className="tl-chat-chip"
                      onClick={() => ask(item.label)}
                    >
                      <span className="tl-chat-chip-ic" aria-hidden="true">
                        <QuickIcon name={item.icon} />
                      </span>
                      <span className="tl-chat-chip-txt">{item.label}</span>
                      <span className="tl-chat-chip-go" aria-hidden="true">›</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="tl-chat-m bot">
                <ChatRichText text={WELCOME_TEXT} />
              </div>

              {history.map((m, i) => {
                const isUser = m.role === 'user';
                const hasAttachments = !isUser && (m.products?.length || m.supportOffer);
                return (
                  <Fragment key={i}>
                    <div
                      ref={i === anchorIndex ? lastAnchorRef : undefined}
                      className={`tl-chat-m ${isUser ? 'user' : 'bot'}`}
                    >
                      {isUser ? m.content : <ChatRichText text={m.content} />}
                    </div>
                    {hasAttachments ? (
                      <div className="tl-chat-attach">
                        {m.products?.length ? <ChatProductCards products={m.products} /> : null}
                        {m.supportOffer ? (
                          <ChatSupportCard
                            offer={m.supportOffer}
                            onSent={text => handleSupportSent(i, text)}
                          />
                        ) : null}
                      </div>
                    ) : null}
                  </Fragment>
                );
              })}

              {busy ? (
                <div
                  className="tl-chat-m bot"
                  aria-label={streamText ? undefined : 'Assistant is typing'}
                >
                  {streamText
                    ? <ChatRichText text={streamText} />
                    : (
                      <span className="tl-chat-dots" aria-hidden="true">
                        <i />
                        <i />
                        <i />
                      </span>
                    )}
                </div>
              ) : null}

              {visibleFollowUps.length ? (
                <div className="tl-chat-followups">
                  {visibleFollowUps.map(label => (
                    <button
                      key={label}
                      type="button"
                      className="tl-chat-followup"
                      onClick={() => ask(label)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              ) : null}
            </>
          )}
        </div>

        <div className="tl-chat-foot">
          <form id="tlChatForm" className="tl-chat-form" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              id="tlChatIn"
              className="tl-chat-in"
              type="text"
              placeholder="Type your question…"
              maxLength={500}
              autoComplete="off"
              value={inputValue}
              onChange={e => setInputValue(e.target.value)}
            />
            <button
              id="tlChatSend"
              className="tl-chat-send"
              type="submit"
              aria-label="Send message"
              disabled={busy}
            >
              <span>Send</span>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h13M13 6l6 6-6 6" />
              </svg>
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
