'use client';
import AdminLink from '../AdminLink.jsx';
import { adminReplaceUrl } from '../../../features/admin/routes.js';
import { useCallback, useEffect, useState } from 'react';
import { ago, api, dateTime, plural } from '../../../features/admin/lib.js';
import { DataTable, Empty, Loading, PageHead, Pager, Problem } from '../AdminUi.jsx';

const FILTERS = [
  ['', 'Everything'],
  ['order', 'Orders'],
  ['return', 'Returns'],
  ['support', 'Support'],
  ['product', 'Products'],
  ['stock', 'Stock'],
  ['staff', 'Team & sign-ins'],
  ['enquiry', 'Enquiries'],
  ['certificate', 'Licences']
];

const ACTIONS = {
  'order.confirm': 'Confirmed payment',
  'order.reject': 'Rejected payment',
  'order.delivery': 'Moved delivery step',
  'order.ship': 'Shipped order',
  'order.cancel': 'Cancelled order',
  'order.refund': 'Recorded refund',
  'order.notes': 'Added note',
  'return.approve': 'Approved return/replacement',
  'return.reject': 'Rejected return/replacement',
  'return.ship': 'Shipped replacement',
  'return.complete': 'Completed return/replacement',
  'return.refund': 'Recorded return refund',
  'support.reply': 'Replied to support ticket',
  'support.status': 'Updated support ticket status',
  'product.create': 'Added product',
  'product.update': 'Changed product',
  'product.delete': 'Deleted product',
  'product.image': 'Changed photo',
  'product.image_delete': 'Removed photo',
  'stock.change': 'Changed stock',
  'stock.untrack': 'Stopped counting stock',
  'staff.login': 'Signed in',
  'staff.create': 'Added team member',
  'staff.update': 'Changed team member',
  'staff.delete': 'Deleted team member',
  'staff.password': 'Changed own password',
  'staff.login_code': 'Switched own sign-in OTP',
  'enquiry.status': 'Updated enquiry',
  'certificate.create': 'Added licence',
  'certificate.update': 'Changed licence',
  'certificate.delete': 'Deleted licence',
  'certificate.document': 'Uploaded document'
};

const STEP_WORD = { add: 'added', remove: 'removed', count: 'counted' };

function ItemCell({ row: r }) {
  if (r.entity === 'order' && r.entityId)
    return (
      <AdminLink className="link mono" href={`#/orders/${r.entityId}`}>
        {r.entityId}
      </AdminLink>
    );
  if (r.entity === 'return' && r.entityId)
    return (
      <AdminLink className="link mono" href="#/returns?status=all">
        {r.entityId}
      </AdminLink>
    );
  if (r.entity === 'support' && r.entityId)
    return (
      <AdminLink className="link mono" href={`#/support?status=all&q=${encodeURIComponent(r.entityId)}`}>
        {r.entityId}
      </AdminLink>
    );
  if ((r.entity === 'product' || r.entity === 'stock') && r.entityId)
    return (
      <AdminLink className="link" href={`#/products/${r.entityId}`}>
        {r.entityId}
      </AdminLink>
    );
  if (r.entity === 'enquiry')
    return (
      <AdminLink className="link" href="#/enquiries?status=all">
        enquiry
      </AdminLink>
    );
  if (r.entity === 'certificate')
    return (
      <AdminLink className="link" href="#/compliance">
        licence
      </AdminLink>
    );
  return r.entityId || '';
}

function DetailsCell({ row: r }) {
  const d = r.detail || {};
  if (r.action === 'stock.change' && d.mode) {
    return `${STEP_WORD[d.mode] || d.mode} ${d.qty}${d.note ? ` · ${d.note}` : ''}`;
  }
  if (r.action === 'staff.login_code') return d.on ? 'On' : 'Off';
  if (r.action === 'enquiry.status') return `→ ${d.status}`;
  const parts = Object.entries(d)
    .filter(([, v]) => v !== '' && v !== null)
    .map(([k, v]) => `${k}: ${v}`);
  return parts.length ? (
    <span className="detail" title={parts.join('\n')}>
      {parts.join(' · ')}
    </span>
  ) : (
    <span className="faint">—</span>
  );
}

const COLUMNS = [
  {
    title: 'When',
    class: 'nowrap',
    cell: (r) => (
      <>
        {dateTime(r.at)}
        <span className="sub">{ago(r.at)}</span>
      </>
    )
  },
  { title: 'Who', cell: (r) => r.by || <span className="faint">Removed account</span> },
  { title: 'What', cell: (r) => ACTIONS[r.action] || r.action },
  { title: 'Item', cell: (r) => <ItemCell row={r} /> },
  { title: 'Details', class: 'hide-narrow', cell: (r) => <DetailsCell row={r} /> }
];

export default function ActivityView({ params }) {
  const [entity, setEntity] = useState(params.get('entity') || '');
  const [page, setPage] = useState(Number(params.get('page')) || 1);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async (targetEntity, targetPage) => {
    const qs = new URLSearchParams({
      ...(targetEntity ? { entity: targetEntity } : {}),
      ...(targetPage > 1 ? { page: targetPage } : {})
    }).toString();
    adminReplaceUrl(`#/activity${qs ? `?${qs}` : ''}`);
    setError(null);
    try {
      const d = await api(`/activity${qs ? `?${qs}` : ''}`);
      setData(d);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    load(entity, page);
  }, [entity, page, load]);

  return (
    <div className="page">
      <PageHead
        title="Activity log"
        sub="Every change made on this panel, with who made it. Nothing here can be edited or deleted."
      />
      <div className="filters">
        <label className="field narrow">
          <span>Show</span>
          <select
            aria-label="Show"
            value={entity}
            onChange={(e) => {
              setEntity(e.target.value);
              setPage(1);
            }}
          >
            {FILTERS.map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? (
        <Problem err={error} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          {data.rows.length ? (
            <DataTable columns={COLUMNS} rows={data.rows} />
          ) : (
            <Empty text="Nothing here yet. Changes made on the panel appear here." />
          )}
          <p className="pager faint">{data.total ? plural(data.total, 'change') : null}</p>
          <Pager page={page} pages={data.pages} go={(p) => setPage(p)} />
        </>
      )}
    </div>
  );
}
