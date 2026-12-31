'use client';
import AdminLink from '../AdminLink.jsx';
import { adminReplaceUrl } from '../../../features/admin/routes.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ago, api, dateTime, num, plural, toast } from '../../../features/admin/lib.js';
import { Badge, Empty, Loading, PageHead, Pager, Problem } from '../AdminUi.jsx';

const TABS = [
  ['new', 'New'],
  ['handled', 'Handled'],
  ['spam', 'Spam'],
  ['all', 'All']
];
const STATUS = {
  new: ['New', 'wait'],
  handled: ['Handled', 'ok'],
  spam: ['Spam', 'bad']
};

function StatusActionBtn({ id, status, className = 'btn small', onDone }) {
  const [busy, setBusy] = useState(false);
  const label = status === 'handled' ? 'Mark handled' : status === 'spam' ? 'Mark spam' : 'Reopen';
  return (
    <button
      className={className}
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await api(`/enquiries/${id}`, { status });
          toast('Updated.');
          await onDone();
        } catch (err) {
          toast(err.message, { tone: 'bad' });
          setBusy(false);
        }
      }}
    >
      {label}
    </button>
  );
}

export default function EnquiriesView({ params, alerts }) {
  const [status, setStatus] = useState(params.get('status') || 'new');
  const [searchInput, setSearchInput] = useState(params.get('q') || '');
  const [queryQ, setQueryQ] = useState(params.get('q') || '');
  const [page, setPage] = useState(Number(params.get('page')) || 1);

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const pageRef = useRef(null);
  const searchRef = useRef(null);
  const typingRef = useRef(0);
  const reqSeqRef = useRef(0);

  const qs = useCallback(
    (next = {}) => {
      const s = next.status ?? status;
      const q = next.q ?? queryQ;
      const n = next.page ?? page;
      return new URLSearchParams({
        status: s,
        ...(q ? { q } : {}),
        ...(n > 1 ? { page: n } : {})
      }).toString();
    },
    [status, queryQ, page]
  );

  const load = useCallback(
    async (s, q, p) => {
      const seq = ++reqSeqRef.current;
      const queryStr = new URLSearchParams({
        status: s,
        ...(q ? { q } : {}),
        ...(p > 1 ? { page: p } : {})
      }).toString();
      adminReplaceUrl(`#/enquiries${queryStr ? `?${queryStr}` : ''}`);
      setError(null);
      try {
        const res = await api(`/enquiries?${queryStr}`);
        if (seq === reqSeqRef.current) setData(res);
      } catch (err) {
        if (seq === reqSeqRef.current) setError(err);
      }
    },
    []
  );

  useEffect(() => {
    load(status, queryQ, page);
  }, [status, queryQ, page, load]);

  useEffect(() => () => clearTimeout(typingRef.current), []);

  const refresh = async () => {
    await load(status, queryQ, page);
    alerts?.();
  };

  return (
    <div className="page" ref={pageRef}>
      <PageHead title="Enquiries" sub="General messages from the website Contact form." />

      <div className="inbox-bar">
        <nav className="tabs" aria-label="Enquiry status">
          {TABS.map(([k, label]) => (
            <AdminLink
              key={k}
              href={`#/enquiries?${qs({ status: k, page: 1 })}`}
              aria-current={status === k ? 'page' : undefined}
              onClick={(e) => {
                e.preventDefault();
                setStatus(k);
                setPage(1);
              }}
            >
              {label}
              {data && <em>{num(data.counts[k] || 0)}</em>}
            </AdminLink>
          ))}
        </nav>

        <div className="inbox-search">
          <input
            ref={searchRef}
            type="search"
            placeholder="Search name, email, topic…"
            aria-label="Search enquiries"
            value={searchInput}
            onChange={(e) => {
              const val = e.target.value;
              setSearchInput(val);
              clearTimeout(typingRef.current);
              if (!val.trim()) {
                setQueryQ('');
                setPage(1);
              } else {
                typingRef.current = setTimeout(() => {
                  setQueryQ(val.trim());
                  setPage(1);
                }, 300);
              }
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return; // search straight away on Enter, without the typing delay
              clearTimeout(typingRef.current);
              setQueryQ(e.currentTarget.value.trim());
              setPage(1);
            }}
          />
          <button
            className="btn small ghost"
            type="button"
            hidden={!searchInput}
            onClick={() => {
              clearTimeout(typingRef.current);
              setSearchInput('');
              setQueryQ('');
              setPage(1);
              searchRef.current?.focus();
            }}
          >
            Clear
          </button>
        </div>
      </div>

      <div className="stack">
        {error ? (
          <Problem err={error} />
        ) : !data ? (
          <Loading kind="cards" text="Loading enquiries…" />
        ) : (
          <>
            {data.enquiries.length ? (
              data.enquiries.map((e) => {
                const [label, tone] = STATUS[e.status] || [e.status, ''];
                const subject = `Re: ${e.topic || 'Your message to TranzLife'}`;
                const gmailBody = e.message ? `\n\n---\n${e.message}` : '';
                const mailHref = e.email
                  ? `mailto:${encodeURIComponent(e.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(gmailBody)}`
                  : '';

                return (
                  <article
                    key={e.id}
                    className={`card q-card${e.status === 'new' ? ' is-open' : e.status === 'spam' ? ' is-muted' : ''}`}
                  >
                    <header className="q-head">
                      <div className="q-head-l">
                        <strong className="q-title">{e.topic || 'General enquiry'}</strong>
                      </div>
                      <div className="q-head-r">
                        <Badge tone={tone}>{label}</Badge>
                        <span className="faint small" title={dateTime(e.createdAt)}>
                          {ago(e.createdAt)}
                        </span>
                      </div>
                    </header>

                    <div className="q-grid">
                      <div className="q-body">
                        {e.message ? (
                          <p className="q-msg">{e.message}</p>
                        ) : (
                          <p className="faint small">No message body.</p>
                        )}
                        {e.handledAt && (
                          <p className="q-item-line">
                            {`${e.status === 'spam' ? 'Marked spam' : 'Handled'} by ${e.handledBy || 'staff'} · ${dateTime(e.handledAt)}`}
                          </p>
                        )}
                      </div>
                      <div className="q-meta">
                        <div className="q-kv">
                          <small>From</small>
                          <div className="q-kv-line">
                            <b>{e.name}</b>
                          </div>
                          {e.email ? (
                            <a className="q-kv-sub" href={mailHref}>
                              {e.email}
                            </a>
                          ) : (
                            <span className="q-kv-sub">No email provided</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <footer className="q-foot">
                      <div className="q-acts">
                        {e.email && e.status !== 'spam' && (
                          <a className={`btn small${e.status === 'new' ? ' primary' : ''}`} href={mailHref}>
                            Reply ↗
                          </a>
                        )}
                        {e.status !== 'handled' && <StatusActionBtn id={e.id} status="handled" onDone={refresh} />}
                        {e.status !== 'new' && <StatusActionBtn id={e.id} status="new" onDone={refresh} />}
                      </div>
                      <div className="q-acts">
                        {e.status !== 'spam' && (
                          <StatusActionBtn
                            id={e.id}
                            status="spam"
                            className="btn small ghost subtle-danger"
                            onDone={refresh}
                          />
                        )}
                      </div>
                    </footer>
                  </article>
                );
              })
            ) : (
              <Empty
                text={
                  queryQ
                    ? 'No enquiries match this search.'
                    : status === 'new'
                      ? 'Nothing new in the inbox.'
                      : 'No enquiries here.'
                }
              />
            )}

            {data.total > 0 && (
              <div className="inbox-foot">
                <span className="faint small">{plural(data.total, 'enquiry', 'enquiries')}</span>
                <Pager
                  page={data.page}
                  pages={data.pages}
                  go={(n) => {
                    setPage(n);
                    pageRef.current?.scrollIntoView();
                  }}
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
