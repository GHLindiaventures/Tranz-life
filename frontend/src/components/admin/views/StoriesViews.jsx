'use client';
import Link from 'next/link';
import AdminLink from '../AdminLink.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, confirmDialog, SHOP_API, shrinkPhoto, toast } from '../../../features/admin/lib.js';
import { DataTable, Empty, Loading, PageHead, Problem } from '../AdminUi.jsx';

const SITE = '/stories';
const coverUrl = (s) =>
  s.imageVersion ? `${SHOP_API}/stories/${encodeURIComponent(s.id)}/image?v=${s.imageVersion}` : s.coverUrl || '';
const fmtStoryDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const FORMAT_HELP = [
  ['Empty line', 'starts a new paragraph'],
  ['## Heading', 'a section heading'],
  ['- item', 'a bullet point (one per line)'],
  ['1. step', 'a numbered step'],
  ['> text', 'a highlighted note'],
  ['=> Button text | /#products', 'a button (inside the note above it)'],
  ['![what it shows](photo:12)', 'a photo (use the button to add one)'],
  ['^ caption', 'a caption under the photo above it'],
  ['| Week | Focus |', 'a table row (the first row is the heading)'],
  ['Q: question  then  A: answer', 'a question that opens to show its answer'],
  ['~ text', 'small print, like a closing disclaimer'],
  ['**bold**  [link](https://…)', 'bold words and links inside any line']
];

function WebsiteSwitch({ story: s, canEdit, onUpdated }) {
  const [busy, setBusy] = useState(false);
  const on = s.status === 'published';

  return (
    <span className="switch-wrap">
      <button
        type="button"
        className="switch"
        role="switch"
        aria-checked={on}
        disabled={!canEdit || busy}
        aria-label={`Show “${s.title}” on the website`}
        title={!canEdit ? 'Only an owner can change this' : on ? 'Shown on the website' : 'Hidden from the website'}
        onKeyDown={(e) => e.stopPropagation()}
        onClick={async (e) => {
          e.stopPropagation();
          const next = !on;
          if (next && !s.hasImage) {
            toast('Add a cover photo first: open the story and choose one.', { tone: 'bad', ms: 6000 });
            return;
          }
          setBusy(true);
          try {
            const saved = await api(`/stories/${s.id}`, { status: next ? 'published' : 'hidden' });
            toast(saved.onWebsite ? 'Shown on the website.' : 'Hidden from the website.');
            onUpdated(saved);
          } catch (err) {
            toast(err.message, { tone: 'bad' });
          } finally {
            setBusy(false);
          }
        }}
      >
        <i aria-hidden="true" />
      </button>
      {!s.hasImage && <small className="sub">No cover photo</small>}
    </span>
  );
}

export function StoriesListView({ admin, go }) {
  const [show, setShow] = useState('all');
  const [stories, setStories] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let active = true;
    api('/stories')
      .then((res) => {
        if (active) setStories(res.stories);
      })
      .catch((err) => {
        if (active) setError(err);
      });
    return () => {
      active = false;
    };
  }, []);

  const rows = stories ? stories.filter((s) => show === 'all' || (show === 'shown') === s.onWebsite) : [];

  return (
    <div className="page">
      <PageHead
        title="Stories"
        sub="The articles on the website’s Stories page, newest first."
        actions={
          admin.role === 'owner' ? (
            <AdminLink className="btn primary" href="#/stories/new">
              + Add story
            </AdminLink>
          ) : null
        }
      />

      <div className="filters">
        <div className="segmented" role="group" aria-label="Show">
          {[
            ['all', 'All'],
            ['shown', 'On the website'],
            ['hidden', 'Not on the website']
          ].map(([key, label]) => (
            <button key={key} type="button" aria-pressed={key === show} onClick={() => setShow(key)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <Problem err={error} />
      ) : !stories ? (
        <Loading kind="thumbs" />
      ) : rows.length ? (
        <DataTable
          rows={rows}
          onRow={(s) => go(`#/stories/${s.id}`)}
          columns={[
            {
              title: '',
              cell: (s) => (s.hasImage ? <img className="thumb" src={coverUrl(s)} alt="" /> : <span className="thumb">—</span>)
            },
            {
              title: 'Story',
              cell: (s) => (
                <>
                  <AdminLink className="link" href={`#/stories/${s.id}`}>
                    {s.title}
                  </AdminLink>
                  <span className="sub">{s.minutes} min read</span>
                </>
              )
            },
            { title: 'Category', class: 'hide-narrow', cell: (s) => s.category },
            { title: 'Date', class: 'hide-narrow', cell: (s) => fmtStoryDate(s.date) },
            {
              title: 'On website',
              cell: (s) => (
                <WebsiteSwitch
                  story={s}
                  canEdit={admin.role === 'owner'}
                  onUpdated={(saved) =>
                    setStories((prev) => prev.map((item) => (item.id === saved.id ? { ...item, ...saved } : item)))
                  }
                />
              )
            }
          ]}
        />
      ) : (
        <Empty text={stories.length ? 'No stories here.' : 'No stories yet. Add the first one.'} />
      )}
    </div>
  );
}

export function StoryFormView({ id, admin, go }) {
  const creating = !id;
  const isOwner = admin.role === 'owner';

  const [story, setStory] = useState(null);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState(null);

  const [values, setValues] = useState({});
  const [coverBlob, setCoverBlob] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [fieldErr, setFieldErr] = useState({ field: '', message: '' });
  const [formErr, setFormErr] = useState('');
  const [saving, setSaving] = useState(false);

  const bodyTextareaRef = useRef(null);
  const articleFileRef = useRef(null);
  const coverFileRef = useRef(null);
  const fieldRefs = useRef({});
  const loadSeqRef = useRef(0);

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setLoadErr(null);
    if (creating) setStory(null);
    try {
      const [s, { products: prods }, { stories: others }] = await Promise.all([
        creating ? Promise.resolve(null) : api(`/stories/${encodeURIComponent(id)}`),
        api('/products'),
        api('/stories')
      ]);
      if (seq !== loadSeqRef.current) return;
      if (!creating && !s) {
        setStory(null);
        setLoadErr(new Error('Story could not be loaded.'));
        return;
      }
      setStory(s);
      setProducts(prods || []);
      setCategories([...new Set((others || []).map((x) => x.category))]);
      setValues({
        title: s?.title ?? '',
        category: s?.category ?? '',
        date: s?.date ?? today(),
        excerpt: s?.excerpt ?? '',
        minutes: s?.minutes ?? '',
        productId: s?.productId ?? '',
        status: s?.status ?? 'published',
        body: s?.body ?? '',
        coverAlt: s?.coverAlt ?? ''
      });
      setCoverBlob(null);
      setPreviewUrl('');
      setFieldErr({ field: '', message: '' });
      setFormErr('');
    } catch (err) {
      if (seq !== loadSeqRef.current) return;
      setLoadErr(err);
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, [creating, id]);

  useEffect(() => {
    load();
    return () => {
      loadSeqRef.current += 1;
    };
  }, [load]);

  if (loading || (!creating && !loadErr && (!story || story.id !== id))) {
    return (
      <div className="page">
        <AdminLink className="back" href="#/stories">
          ← Stories
        </AdminLink>
        <Loading kind="form" />
      </div>
    );
  }
  if (loadErr || (!creating && !story)) {
    return (
      <div className="page">
        <AdminLink className="back" href="#/stories">
          ← Stories
        </AdminLink>
        <Problem err={loadErr || new Error('Story not found.')} />
      </div>
    );
  }

  const s = story;
  const lock = !isOwner;
  const setField = (k, v) => setValues((prev) => ({ ...prev, [k]: v }));

  const productOptions = [
    ['', 'None'],
    ...products.filter((p) => p.status === 'active' || p.id === s?.productId).map((p) => [p.id, p.name])
  ];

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
            disabled={lock}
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
              if (name === 'body') bodyTextareaRef.current = el;
            }}
            name={name}
            rows={opts.rows || 3}
            disabled={lock}
            required={Boolean(opts.required)}
            placeholder={opts.placeholder || ''}
            value={values[name] ?? ''}
            onChange={(e) => setField(name, e.target.value)}
          />
        ) : (
          <>
            <input
              ref={(el) => {
                fieldRefs.current[name] = el;
              }}
              name={name}
              type={opts.type || 'text'}
              min={opts.min}
              max={opts.max}
              step={opts.step}
              inputMode={opts.inputMode}
              disabled={lock}
              required={Boolean(opts.required)}
              placeholder={opts.placeholder || ''}
              list={opts.suggestions ? `dl-${name}` : undefined}
              value={values[name] ?? ''}
              onChange={(e) => setField(name, e.target.value)}
            />
            {opts.suggestions && (
              <datalist id={`dl-${name}`}>
                {opts.suggestions.map((opt) => (
                  <option key={opt} value={opt} />
                ))}
              </datalist>
            )}
          </>
        )}
        {opts.help && <small>{opts.help}</small>}
        {hasErr && <span className="field-error">{fieldErr.message}</span>}
      </label>
    );
  };

  const insertArticlePhotoLine = (line) => {
    const ta = bodyTextareaRef.current;
    const value = String(values.body ?? '');
    const a = ta ? ta.selectionStart : value.length;
    const b = ta ? ta.selectionEnd : value.length;
    const before = value.slice(0, a);
    const after = value.slice(b);
    const pre = before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
    const post = after && !after.startsWith('\n\n') ? (after.startsWith('\n') ? '\n' : '\n\n') : '';
    const nextVal = before + pre + line + post + after;
    const cursorAt = (before + pre + line).length;
    setField('body', nextVal);
    setTimeout(() => {
      ta?.focus();
      ta?.setSelectionRange(cursorAt, cursorAt);
    }, 0);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErr({ field: '', message: '' });
    setFormErr('');
    setSaving(true);
    try {
      let saved = creating ? await api('/stories', values) : await api(`/stories/${s.id}`, values);
      if (coverBlob) saved = await api(`/stories/${saved.id}/image`, coverBlob);
      toast(
        saved.onWebsite
          ? creating
            ? 'Story added to the website.'
            : 'Saved.'
          : saved.status === 'hidden'
            ? 'Saved. It is hidden from the website.'
            : 'Saved. Add a cover photo to show it on the website.'
      );
      if (creating) go(`#/stories/${saved.id}`);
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
      <AdminLink className="back" href="#/stories">
        ← Stories
      </AdminLink>
      <PageHead
        title={creating ? 'Add a story' : s.title}
        sub={
          creating
            ? 'It shows on the Stories page once it is saved as Shown with a cover photo.'
            : `Website address: /stories/${s.id}`
        }
      />

      <form className="stack" noValidate onSubmit={handleSubmit}>
        {!isOwner && <p className="note warn">Only an owner can add or change stories.</p>}

        <section className="card">
          <h2>Story</h2>
          <div className="form-grid">
            {fieldBox('title', 'Title', {
              required: true,
              class: 'span-2',
              placeholder: 'Five habits your liver will thank you for'
            })}
            {fieldBox('category', 'Category', {
              required: true,
              suggestions: categories,
              help: 'Stories with the same category share a tab on the Stories page.'
            })}
            {fieldBox('date', 'Date shown', { type: 'date' })}
            {fieldBox('excerpt', 'Summary for the story card', {
              type: 'textarea',
              rows: 3,
              class: 'span-2',
              help: 'Leave empty to use the start of the article.'
            })}
            {fieldBox('minutes', 'Reading time (minutes)', {
              type: 'number',
              min: 1,
              max: 120,
              step: 1,
              inputMode: 'numeric',
              help: 'Leave empty to work it out from the article.'
            })}
            {fieldBox('productId', 'Product shown beside it', {
              type: 'select',
              options: productOptions,
              help: 'Readers can add it to their bag from the story.'
            })}
            {fieldBox('status', 'On the website', {
              type: 'select',
              options: [
                ['published', 'Shown'],
                ['hidden', 'Hidden: off the website']
              ]
            })}
          </div>
        </section>

        <section className="card">
          <div className="card-head">
            <h2>Article</h2>
            <span>
              <button
                className="btn small"
                type="button"
                disabled={!isOwner || !s}
                title={s ? '' : 'Save the story first'}
                onClick={() => articleFileRef.current?.click()}
              >
                + Add a photo to the article
              </button>
              <input
                ref={articleFileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const blob = await shrinkPhoto(file);
                    const { photoId } = await api(`/stories/${s.id}/photos`, blob);
                    insertArticlePhotoLine(
                      `![${file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ')}](photo:${photoId})\n^ `
                    );
                    toast(
                      'Photo added. Change the words in [ ] to say what it shows, write a caption after ^ (or delete that line), then save.',
                      { ms: 8000 }
                    );
                  } catch (err) {
                    toast(err.message, { tone: 'bad' });
                  }
                }}
              />
            </span>
          </div>

          {creating && <p className="hint">Photos can be added to the article once the story is saved.</p>}
          <div className="form-grid">
            {fieldBox('body', 'Article', {
              type: 'textarea',
              rows: 22,
              required: true,
              class: 'span-2',
              placeholder:
                'Write the article here.\n\nLeave an empty line between paragraphs.\n\n## A section heading\n\n- a bullet point\n- another one\n\n> A highlighted note'
            })}
          </div>

          <details className="table-toggle">
            <summary>How to format the article</summary>
            <dl className="kv">
              {FORMAT_HELP.map(([code, what]) => (
                <div key={code} style={{ display: 'contents' }}>
                  <dt className="mono">{code}</dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          </details>
        </section>

        <section className="card">
          <h2>Cover photo</h2>
          <div className="photo">
            <div>
              {previewUrl ? (
                <img src={previewUrl} alt="New cover photo (saved with the story)" />
              ) : s?.hasImage ? (
                <img src={coverUrl(s)} alt="Cover photo" />
              ) : (
                <span className="thumb">No photo</span>
              )}
            </div>
            <div className="actions">
              <button
                className="btn"
                type="button"
                disabled={!isOwner}
                onClick={() => coverFileRef.current?.click()}
              >
                {s?.hasImage ? 'Change photo' : 'Choose photo'}
              </button>
              {s?.hasImage && isOwner && (
                <button
                  className="btn ghost"
                  type="button"
                  onClick={async () => {
                    if (
                      !(await confirmDialog({
                        title: 'Remove the cover photo?',
                        text: 'The story leaves the website until it has a cover photo again.',
                        confirm: 'Remove',
                        danger: true
                      }))
                    ) {
                      return;
                    }
                    try {
                      await api(`/stories/${s.id}/image/delete`, {});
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
                ref={coverFileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const blob = await shrinkPhoto(file);
                    setCoverBlob(blob);
                    setPreviewUrl(URL.createObjectURL(blob));
                  } catch (err) {
                    toast(err.message, { tone: 'bad' });
                  }
                }}
              />
            </div>
          </div>

          <div className="form-grid">
            {fieldBox('coverAlt', 'What the photo shows', {
              class: 'span-2',
              placeholder: 'A cup of tulsi tea',
              help: 'Read out to people who cannot see the photo.'
            })}
          </div>
          <p className="hint">
            Shown on the story card and at the top of the article. A wide (landscape) photo looks best. JPG, PNG or
            WebP. A story without a cover photo is not shown on the website.
          </p>
        </section>

        <p className="form-error" role="alert" hidden={!formErr}>
          {formErr}
        </p>

        <div className="actions">
          <button className="btn primary" type="submit" disabled={!isOwner || saving}>
            {creating ? 'Add story' : 'Save changes'}
          </button>
          {s?.onWebsite && (
            <Link className="btn ghost" href={`${SITE}/${encodeURIComponent(s.id)}`} target="_blank" rel="noopener">
              View on the website ↗
            </Link>
          )}
          {!creating && isOwner && (
            <button
              className="btn danger"
              type="button"
              onClick={async () => {
                if (
                  !(await confirmDialog({
                    title: `Delete “${s.title}”?`,
                    text: 'It is removed from the website for good, with its photos. To take it off the website for now, set it to Hidden instead.',
                    confirm: 'Delete',
                    danger: true
                  }))
                ) {
                  return;
                }
                try {
                  await api(`/stories/${s.id}/delete`, {});
                  toast('Deleted.');
                  go('#/stories');
                } catch (err) {
                  toast(err.message, { tone: 'bad' });
                }
              }}
            >
              Delete story
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
