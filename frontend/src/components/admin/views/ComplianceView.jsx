'use client';
import AdminLink from '../AdminLink.jsx';
import { useCallback, useEffect, useState } from 'react';
import {
  api,
  confirmDialog,
  date,
  formDialog,
  openFile,
  shortName,
  toast,
  uploadFile
} from '../../../features/admin/lib.js';
import { Badge, DataTable, Empty, Loading, PageHead, Problem } from '../AdminUi.jsx';

const FILTERS = [
  ['all', 'All'],
  ['expired', 'Expired'],
  ['expiring', 'Expiring soon'],
  ['valid', 'Valid'],
  ['no_expiry', 'No expiry']
];

const SUGGEST = [
  'FSSAI licence',
  'GST registration',
  'AYUSH manufacturing licence',
  'GMP certificate',
  'ISO 9001:2015',
  'MSME / Udyam registration',
  'Trade mark registration',
  'Lab test report (COA)'
];

function CertStatusBadge({ cert: c }) {
  if (c.status === 'expired') {
    return (
      <Badge tone="bad">
        Expired {-c.daysLeft} {-c.daysLeft === 1 ? 'day' : 'days'} ago
      </Badge>
    );
  }
  if (c.status === 'expiring') {
    return (
      <Badge tone="wait">
        {c.daysLeft === 0 ? 'Expires today' : `${c.daysLeft} ${c.daysLeft === 1 ? 'day' : 'days'} left`}
      </Badge>
    );
  }
  if (c.status === 'valid') return <Badge tone="ok">Valid</Badge>;
  return <Badge>No expiry</Badge>;
}

export default function ComplianceView({ admin, onChange }) {
  const owner = admin.role === 'owner';
  const [data, setData] = useState(null);
  const [products, setProducts] = useState([]);
  const [filter, setFilter] = useState('all');
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [certData, prods] = await Promise.all([
        api('/certificates'),
        api('/products')
          .then((r) => r.products || [])
          .catch(() => [])
      ]);
      setData(certData);
      setProducts(prods);
    } catch (err) {
      setError(err);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const reload = async (message) => {
    if (message) toast(message);
    await load();
    onChange?.();
  };

  const names = Object.fromEntries(products.map((p) => [p.id, shortName(p.name)]));

  const editCert = (c) =>
    formDialog({
      title: c ? `Change ${c.name}` : 'Add a licence or certificate',
      text: c ? null : 'Add the documents the business holds to get a reminder 60 days before each one expires.',
      fields: [
        {
          name: 'name',
          label: 'Name',
          required: true,
          value: c?.name,
          suggestions: SUGGEST,
          placeholder: 'e.g. FSSAI licence'
        },
        { name: 'kind', label: 'Type', type: 'select', value: c?.kind || 'licence', options: Object.entries(data.kinds) },
        { name: 'number', label: 'Number', value: c?.number, placeholder: 'Licence or certificate number' },
        { name: 'issuer', label: 'Issued by', value: c?.issuer, placeholder: 'e.g. FSSAI, Government of India' },
        { name: 'issuedOn', label: 'Issued on', type: 'date', value: c?.issuedOn || '' },
        {
          name: 'expiresOn',
          label: 'Expires on',
          type: 'date',
          value: c?.expiresOn || '',
          help: 'Leave empty if it does not expire.'
        },
        {
          name: 'products',
          label: 'Applies to',
          type: 'checks',
          value: c?.products || [],
          options: products.map((p) => [p.id, shortName(p.name)]),
          help: 'Leave all unticked when it covers the whole company.'
        },
        { name: 'notes', label: 'Notes', type: 'textarea', value: c?.notes, placeholder: 'e.g. Renew 90 days before expiry' }
      ],
      submit: c ? 'Save' : 'Add',
      onSubmit: (v) => api(c ? `/certificates/${c.id}` : '/certificates', v)
    }).then((r) => r && reload(c ? 'Saved.' : `${r.certificate.name} added.`));

  const uploadDoc = (c) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,image/jpeg,image/png';
    input.hidden = true;
    input.addEventListener('change', async () => {
      const file = input.files[0];
      input.remove();
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) {
        toast('That file is too big. The largest is 5 MB.', { tone: 'bad' });
        return;
      }
      try {
        await uploadFile(`/certificates/${c.id}/document`, file);
        reload(`Document saved for ${c.name}.`);
      } catch (err) {
        toast(err.message, { tone: 'bad' });
      }
    });
    document.body.append(input);
    input.click();
  };

  const removeCert = async (c) => {
    if (
      !(await confirmDialog({
        title: `Delete ${c.name}?`,
        text: 'Its document is deleted too. This cannot be undone.',
        confirm: 'Delete',
        danger: true
      }))
    ) {
      return;
    }
    try {
      await api(`/certificates/${c.id}/delete`, {});
      reload(`${c.name} deleted.`);
    } catch (err) {
      toast(err.message, { tone: 'bad' });
    }
  };

  const openDoc = async (c) => {
    try {
      await openFile(`/certificates/${c.id}/document`);
    } catch (err) {
      toast(err.message, { tone: 'bad' });
    }
  };

  const counts = data ? { all: data.certificates.length } : {};
  if (data) {
    for (const c of data.certificates) counts[c.status] = (counts[c.status] || 0) + 1;
  }
  const list = data ? data.certificates.filter((c) => filter === 'all' || c.status === filter) : [];

  const columns = [
    {
      title: 'Name',
      cell: (c) => (
        <>
          <b>{c.name}</b>
          <span className="sub">{[data.kinds[c.kind], c.number, c.issuer].filter(Boolean).join(' · ')}</span>
        </>
      )
    },
    {
      title: 'Applies to',
      class: 'hide-narrow',
      cell: (c) =>
        c.products.length ? c.products.map((id) => names[id] || id).join(', ') : <span className="faint">Whole company</span>
    },
    { title: 'Issued', class: 'hide-narrow nowrap', cell: (c) => (c.issuedOn ? date(c.issuedOn) : '—') },
    {
      title: 'Expires',
      class: 'nowrap',
      cell: (c) => (
        <>
          {c.expiresOn ? date(c.expiresOn) : '—'}
          <span className="sub">
            <CertStatusBadge cert={c} />
          </span>
        </>
      )
    },
    {
      title: 'Document',
      cell: (c) => (
        <>
          {c.document ? (
            <button className="link" type="button" onClick={() => openDoc(c)}>
              Open {c.document.type === 'application/pdf' ? 'PDF' : 'image'}
            </button>
          ) : (
            <span className="faint">None</span>
          )}
          {owner && (
            <button className="link small-link" type="button" onClick={() => uploadDoc(c)}>
              {c.document ? 'Replace' : 'Upload'}
            </button>
          )}
        </>
      )
    },
    {
      title: '',
      class: 'right nowrap',
      cell: (c) =>
        owner ? (
          <>
            <button className="btn small" type="button" onClick={() => editCert(c)}>
              Change
            </button>{' '}
            <button className="btn small ghost" type="button" onClick={() => removeCert(c)}>
              Delete
            </button>
          </>
        ) : null
    }
  ];

  return (
    <div className="page">
      <PageHead
        title="Licences & certificates"
        sub="What the business holds, with a reminder 60 days before each one expires. Documents are private to staff."
        actions={
          owner && data ? (
            <button className="btn primary" type="button" onClick={() => editCert(null)}>
              + Add
            </button>
          ) : null
        }
      />

      {error ? (
        <Problem err={error} />
      ) : !data ? (
        <Loading />
      ) : (
        <>
          <nav className="tabs" aria-label="Status">
            {FILTERS.map(([k, label]) => (
              <AdminLink
                key={k}
                href="#/compliance"
                aria-current={k === filter ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  setFilter(k);
                }}
              >
                {label}
                <em>{counts[k] || 0}</em>
              </AdminLink>
            ))}
          </nav>

          {list.length ? (
            <DataTable columns={columns} rows={list} />
          ) : (
            <Empty
              text={
                data.certificates.length
                  ? 'Nothing with this status.'
                  : 'No licences or certificates yet. Add your FSSAI licence, GST registration and any GMP or ISO certificates to get reminders before they expire.'
              }
            />
          )}
        </>
      )}
    </div>
  );
}
