'use client';
import AdminLink from '../AdminLink.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, confirmDialog, inr, num, shrinkPhoto, toast } from '../../../features/admin/lib.js';
import {
  Badge,
  DataTable,
  Empty,
  Loading,
  PageHead,
  photoUrl,
  Problem,
  ProductThumb,
  StockBadge
} from '../AdminUi.jsx';

const CATEGORIES = [
  ['gummies', 'Gummies'],
  ['rollon', 'Roll-ons'],
  ['inhaler', 'Inhaler'],
  ['liquid', 'Liquid'],
  ['other', 'Other']
];
const CATEGORY = Object.fromEntries(CATEGORIES);

export function ProductsListView({ admin, go }) {
  const [show, setShow] = useState('all');
  const [products, setProducts] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    api('/products')
      .then((res) => {
        if (active) setProducts(res.products);
      })
      .catch((err) => {
        if (active) setError(err);
      });
    return () => {
      active = false;
    };
  }, []);

  const rows = products ? products.filter((p) => show === 'all' || p.status === show) : [];

  return (
    <div className="page">
      <PageHead
        title="Products"
        sub="What the website sells. Hidden products are off the website but keep their orders."
        actions={
          admin.role === 'owner' ? (
            <AdminLink className="btn primary" href="#/products/new">
              + Add product
            </AdminLink>
          ) : null
        }
      />

      <div className="filters">
        <div className="segmented" role="group" aria-label="Show">
          {[
            ['all', 'All'],
            ['active', 'On the website'],
            ['hidden', 'Hidden']
          ].map(([key, label]) => (
            <button key={key} type="button" aria-pressed={key === show} onClick={() => setShow(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <Problem err={error} />
      ) : !products ? (
        <Loading kind="thumbs" />
      ) : rows.length ? (
        <DataTable
          rows={rows}
          onRow={(p) => go(`#/products/${p.id}`)}
          columns={[
            { title: '', cell: (p) => <ProductThumb product={p} /> },
            {
              title: 'Product',
              cell: (p) => (
                <>
                  <AdminLink className="link" href={`#/products/${p.id}`}>
                    {p.name}
                  </AdminLink>
                  <span className="sub">{p.size || p.id}</span>
                </>
              )
            },
            { title: 'Category', class: 'hide-narrow', cell: (p) => CATEGORY[p.category] || p.category },
            { title: 'Price', class: 'right num', cell: (p) => inr(p.price) },
            { title: 'Stock', cell: (p) => <StockBadge product={p} /> },
            {
              title: 'Website',
              cell: (p) => (p.status === 'active' ? <Badge tone="ok">Shown</Badge> : <Badge>Hidden</Badge>)
            }
          ]}
        />
      ) : (
        <Empty text="No products here." />
      )}
    </div>
  );
}

export function ProductFormView({ id, admin, go }) {
  const creating = !id;
  const isOwner = admin.role === 'owner';

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(!creating);
  const [loadErr, setLoadErr] = useState(null);

  const [values, setValues] = useState({});
  const [photoBlob, setPhotoBlob] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fieldErr, setFieldErr] = useState({ field: '', message: '' });
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef(null);
  const fieldRefs = useRef({});
  const loadSeqRef = useRef(0);

  const initFromProduct = useCallback(
    (p) => {
      setProduct(p);
      setValues({
        name: p?.name ?? '',
        shortName: p?.shortName ?? '',
        category: p?.category ?? 'gummies',
        tag: p?.tag ?? '',
        size: p?.size ?? '',
        description: p?.description ?? '',
        ingredients: (p?.ingredients || []).join('\n'),
        directions: p?.directions ?? '',
        price: p?.price ?? '',
        status: p?.status ?? 'active',
        sortOrder: p?.sortOrder ?? 100,
        barcode: p?.barcode ?? '',
        openingStock: 0,
        lowStockAt: p?.lowStockAt ?? 20,
        weightG: p?.weightG ?? 250
      });
      setPhotoBlob(null);
      setPreviewUrl('');
      setFieldErr({ field: '', message: '' });
      setFormErr('');
    },
    []
  );

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    if (creating) {
      initFromProduct(null);
      setLoadErr(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadErr(null);
    try {
      const p = await api(`/products/${encodeURIComponent(id)}`);
      if (seq !== loadSeqRef.current) return;
      if (!p) {
        setProduct(null);
        setLoadErr(new Error('Product could not be loaded.'));
        return;
      }
      initFromProduct(p);
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setLoadErr(err);
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [creating, id, initFromProduct]);

  useEffect(() => {
    load();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [load]);

  if (loading || (!creating && !loadErr && (!product || product.id !== id))) {
    return (
      <div className="page">
        <AdminLink className="back" href="#/products">
          ← Products
        </AdminLink>
        <Loading kind="form" />
      </div>
    );
  }
  if (loadErr || (!creating && !product)) {
    return (
      <div className="page">
        <AdminLink className="back" href="#/products">
          ← Products
        </AdminLink>
        <Problem err={loadErr || new Error('Product not found.')} />
      </div>
    );
  }

  const p = product;
  const textLocked = !isOwner || Boolean(p?.builtIn);
  const setField = (k, v) => setValues((prev) => ({ ...prev, [k]: v }));

  const fieldBox = (name, label, opts = {}) => {
    const hasErr = fieldErr.field === name;
    return (
      <label className={`field ${opts.class || ''}${hasErr ? ' has-error' : ''}`} key={name}>
        <span>{label}</span>
        {opts.type === 'select' ? (
          <select
            ref={(el) => {
              fieldRefs.current[name] = el;
            }}
            name={name}
            disabled={Boolean(opts.disabled)}
            required={Boolean(opts.required)}
            value={values[name] ?? ''}
            onChange={(e) => setField(name, e.target.value)}
          >
            {opts.options.map(([v, lbl]) => (
              <option key={v} value={v}>
                {lbl}
              </option>
            ))}
          </select>
        ) : opts.type === 'textarea' ? (
          <textarea
            ref={(el) => {
              fieldRefs.current[name] = el;
            }}
            name={name}
            rows={opts.rows || 4}
            disabled={Boolean(opts.disabled)}
            required={Boolean(opts.required)}
            value={values[name] ?? ''}
            onChange={(e) => setField(name, e.target.value)}
          />
        ) : (
          <input
            ref={(el) => {
              fieldRefs.current[name] = el;
            }}
            name={name}
            type={opts.type || 'text'}
            min={opts.min}
            step={opts.step}
            inputMode={opts.inputMode}
            placeholder={opts.placeholder || ''}
            disabled={Boolean(opts.disabled)}
            required={Boolean(opts.required)}
            value={values[name] ?? ''}
            onChange={(e) => setField(name, e.target.value)}
          />
        )}
        {opts.help && <small>{opts.help}</small>}
        {hasErr && <span className="field-error">{fieldErr.message}</span>}
      </label>
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErr({ field: '', message: '' });
    setFormErr('');
    setSaving(true);
    const payload = { ...values };
    if (p?.builtIn) {
      for (const k of ['name', 'shortName', 'category', 'tag', 'size', 'description', 'ingredients', 'directions']) {
        delete payload[k];
      }
    }
    try {
      const saved = creating ? await api('/products', payload) : await api(`/products/${p.id}`, payload);
      if (photoBlob) await api(`/products/${saved.id}/image`, photoBlob);
      toast(creating ? `${saved.name} added.` : 'Saved.');
      if (creating) go(`#/products/${saved.id}`);
      else await load();
    } catch (err) {
      if (err.field && fieldRefs.current[err.field]) {
        setFieldErr({ field: err.field, message: err.message });
        fieldRefs.current[err.field].focus();
      } else {
        setFormErr(err.message);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <AdminLink className="back" href="#/products">
        ← Products
      </AdminLink>
      <PageHead
        title={creating ? 'Add a product' : p.name}
        sub={creating ? 'It shows in the shop as soon as it is saved as Shown.' : `Website id: ${p.id}`}
      />

      <form className="stack" noValidate onSubmit={handleSubmit}>
        {!isOwner && (
          <p className="note warn">
            Only an owner can add or change products. You can count and change stock on the Inventory page.
          </p>
        )}
        {p?.builtIn && (
          <p className="note">
            This is one of the six products with a 3D design on the website, so its name, text and pictures are part of
            the website. Here you can change its price, hide it, and set its low-stock warning.
          </p>
        )}

        <section className="card">
          <h2>Details</h2>
          <div className="form-grid">
            {fieldBox('name', 'Product name', {
              disabled: textLocked,
              required: true,
              class: 'span-2',
              placeholder: 'TranzLife Sleep Gummies'
            })}
            {fieldBox('shortName', 'Short name', {
              disabled: textLocked,
              placeholder: 'Sleep Gummies',
              help: 'Used where space is tight.'
            })}
            {fieldBox('category', 'Category', { disabled: textLocked, type: 'select', options: CATEGORIES })}
            {fieldBox('tag', 'Tag', {
              disabled: textLocked,
              placeholder: 'Sleep support',
              help: 'The small label on the shop card.'
            })}
            {fieldBox('size', 'Pack size', { disabled: textLocked, placeholder: '60 gummies' })}
            {fieldBox('description', 'Description', {
              disabled: textLocked,
              type: 'textarea',
              rows: 4,
              class: 'span-2'
            })}
            {fieldBox('ingredients', 'Key ingredients (one per line)', {
              disabled: textLocked,
              type: 'textarea',
              rows: 4
            })}
            {fieldBox('directions', 'How to use', { disabled: textLocked, type: 'textarea', rows: 4 })}
          </div>
        </section>

        <section className="card">
          <h2>Price and website</h2>
          <div className="form-grid">
            {fieldBox('price', 'Price (₹, including taxes)', {
              type: 'number',
              min: 1,
              step: 1,
              required: true,
              disabled: !isOwner,
              inputMode: 'numeric'
            })}
            {fieldBox('status', 'On the website', {
              type: 'select',
              options: [
                ['active', 'Shown: customers can buy it'],
                ['hidden', 'Hidden: off the website']
              ],
              disabled: !isOwner
            })}
            {fieldBox('sortOrder', 'Position in the shop', {
              type: 'number',
              step: 1,
              disabled: !isOwner,
              help: 'Lower numbers come first.'
            })}
            {fieldBox('barcode', 'Barcode (EAN)', { inputMode: 'numeric', disabled: !isOwner })}
          </div>
        </section>

        <section className="card">
          <h2>Stock</h2>
          <div className="form-grid">
            {creating ? (
              fieldBox('openingStock', 'Units in stock now', {
                type: 'number',
                min: 0,
                step: 1,
                inputMode: 'numeric',
                help: '0 shows it as sold out until stock arrives.'
              })
            ) : (
              <div className="field">
                <span>Now</span>
                <p>
                  <StockBadge product={p} />{' '}
                  {p.trackStock
                    ? `${num(p.stock)} in stock, ${num(p.held)} held by unpaid orders`
                    : 'Not counted yet, so it never sells out.'}
                </p>
                <AdminLink className="link" href="#/inventory">
                  Change stock on the Inventory page
                </AdminLink>
              </div>
            )}
            {fieldBox('lowStockAt', 'Warn when available falls to', {
              type: 'number',
              min: 0,
              step: 1,
              disabled: !isOwner,
              inputMode: 'numeric'
            })}
            {fieldBox('weightG', 'Packed weight of one unit (grams)', {
              type: 'number',
              min: 1,
              step: 1,
              disabled: !isOwner,
              inputMode: 'numeric',
              help: 'With its own packing. The courier’s rate, so the delivery charge, depends on it.'
            })}
          </div>
        </section>

        {!p?.builtIn && (
          <section className="card">
            <h2>Photo</h2>
            <div className="photo">
              <div>
                {previewUrl ? (
                  <img src={previewUrl} alt="New photo (saved with the product)" />
                ) : p?.hasImage ? (
                  <img src={photoUrl(p)} alt="Product photo" />
                ) : (
                  <span className="thumb">No photo</span>
                )}
              </div>
              <div className="actions">
                <button
                  className="btn"
                  type="button"
                  disabled={!isOwner}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {p?.hasImage ? 'Change photo' : 'Choose photo'}
                </button>
                {p?.hasImage && isOwner && (
                  <button
                    className="btn ghost"
                    type="button"
                    onClick={async () => {
                      if (!(await confirmDialog({ title: 'Remove the photo?', confirm: 'Remove', danger: true }))) {
                        return;
                      }
                      try {
                        await api(`/products/${p.id}/image/delete`, {});
                        toast('Photo removed.');
                        await load();
                      } catch (err) {
                        toast(err.message, { tone: 'bad' });
                      }
                    }}
                  >
                    Remove photo
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const blob = await shrinkPhoto(file);
                      setPhotoBlob(blob);
                      setPreviewUrl(URL.createObjectURL(blob));
                    } catch (err) {
                      toast(err.message, { tone: 'bad' });
                    }
                  }}
                />
              </div>
            </div>
            <p className="hint">A square photo on a plain background looks best on the website. JPG, PNG or WebP.</p>
          </section>
        )}

        <p className="form-error" role="alert" hidden={!formErr}>
          {formErr}
        </p>

        <div className="actions">
          <button className="btn primary" type="submit" disabled={!isOwner || saving}>
            {creating ? 'Add product' : 'Save changes'}
          </button>
          {!creating && (
            <AdminLink className="btn ghost" href={`#/reviews?product=${encodeURIComponent(p.id)}`}>
              View reviews →
            </AdminLink>
          )}
          {!creating && isOwner && !p.builtIn && (
            <button
              className="btn danger"
              type="button"
              onClick={async () => {
                if (p.timesOrdered) {
                  toast(`${p.name} has orders, so it is kept for their history. Set it to Hidden instead.`, {
                    tone: 'bad',
                    ms: 7000
                  });
                  return;
                }
                if (
                  !(await confirmDialog({
                    title: `Delete ${p.name}?`,
                    text: 'It was never ordered, so it is removed completely.',
                    confirm: 'Delete',
                    danger: true
                  }))
                ) {
                  return;
                }
                try {
                  await api(`/products/${p.id}/delete`, {});
                  toast('Deleted.');
                  go('#/products');
                } catch (err) {
                  toast(err.message, { tone: 'bad' });
                }
              }}
            >
              Delete product
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
