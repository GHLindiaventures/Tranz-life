// Stories: the website's blog (stories.html). Every story is managed here: owners add, change, hide and delete them;
// the website has none of its own. The article is plain text (frontend/src/utils/story-text.js); a story needs a
// cover photo to show on the website.
import {
  api, clearErrors, confirmDialog, empty, field, fill, h, loading, pageHead, problem, readValues,
  SHOP_API, showError, table, toast
} from './lib.js';
import { shrinkPhoto } from './products.js';

const SITE = '/stories.html';

// the cover: an uploaded photo, or one of the website's own (public/assets)
const coverUrl = s => s.imageVersion ? `${SHOP_API}/stories/${encodeURIComponent(s.id)}/image?v=${s.imageVersion}` : s.coverUrl || '';
const date = iso => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const storyThumb = s => s.hasImage ? h('img', { class:'thumb', src:coverUrl(s), alt:'' }) : h('span', { class:'thumb' }, '—');

// The toggle switch in the list: shows or hides the story on the website straight away (owners; staff see it locked).
// A story with no cover photo cannot be switched on: it would not show anyway.
function websiteSwitch(s, { canEdit, onChange }){
  const on = s.status === 'published';
  const btn = h('button', {
    type:'button', class:'switch', role:'switch', 'aria-checked':String(on), disabled:!canEdit,
    'aria-label':`Show “${s.title}” on the website`, title:!canEdit ? 'Only an owner can change this' : on ? 'Shown on the website' : 'Hidden from the website',
    on:{
      keydown:e => e.stopPropagation(),   // Enter / Space work the switch, not open the row
      click:async e => {
        e.stopPropagation();
        const next = btn.getAttribute('aria-checked') !== 'true';
        if (next && !s.hasImage) return toast('Add a cover photo first: open the story and choose one.', { tone:'bad', ms:6000 });
        btn.disabled = true;
        try {
          const saved = await api(`/stories/${s.id}`, { status:next ? 'published' : 'hidden' });
          Object.assign(s, saved);
          btn.setAttribute('aria-checked', String(saved.status === 'published'));
          btn.title = saved.status === 'published' ? 'Shown on the website' : 'Hidden from the website';
          toast(saved.onWebsite ? 'Shown on the website.' : 'Hidden from the website.');
          onChange();
        } catch(err){ toast(err.message, { tone:'bad' }); }
        finally { btn.disabled = !canEdit; }
      }
    }
  }, h('i', { 'aria-hidden':'true' }));
  return h('span', { class:'switch-wrap' }, btn, !s.hasImage ? h('small', { class:'sub' }, 'No cover photo') : null);
}

// ---------- the list ----------
export async function renderList(view, { admin, go }){
  let show = 'all';
  const results = h('div', {}, loading());
  fill(view,
    pageHead('Stories', 'The articles on the website’s Stories page, newest first.',
      admin.role === 'owner' ? h('a', { class:'btn primary', href:'#/stories/new' }, '+ Add story') : null),
    h('div', { class:'filters' }, h('div', { class:'segmented', role:'group', 'aria-label':'Show' },
      [['all', 'All'], ['shown', 'On the website'], ['hidden', 'Not on the website']].map(([key, label]) =>
        h('button', { type:'button', 'aria-pressed':String(key === show), on:{ click:e => {
          show = key;
          e.currentTarget.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
          draw();
        } } }, label)))),
    results);

  let stories;
  try { ({ stories } = await api('/stories')); } catch(err){ fill(results, problem(err)); return; }
  function draw(){
    const rows = stories.filter(s => show === 'all' || (show === 'shown') === s.onWebsite);
    fill(results, rows.length ? table([
      { title:'', cell:storyThumb },
      { title:'Story', cell:s => [h('a', { class:'link', href:`#/stories/${s.id}` }, s.title), h('span', { class:'sub' }, `${s.minutes} min read`)] },
      { title:'Category', class:'hide-narrow', cell:s => s.category },
      { title:'Date', class:'hide-narrow', cell:s => date(s.date) },
      { title:'On website', cell:s => websiteSwitch(s, { canEdit:admin.role === 'owner', onChange:() => { if (show !== 'all') draw(); } }) }
    ], rows, s => go(`#/stories/${s.id}`)) : empty(stories.length ? 'No stories here.' : 'No stories yet. Add the first one.'));
  }
  draw();
}

// ---------- adding and changing one ----------
function coverSection(s, { canEdit, onPick, onRemoved, altField }){
  const preview = h('div', {}, s?.hasImage ? h('img', { src:coverUrl(s), alt:'Cover photo' }) : h('span', { class:'thumb' }, 'No photo'));
  const input = h('input', { type:'file', accept:'image/jpeg,image/png,image/webp', class:'sr', on:{ change:async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const blob = await shrinkPhoto(file);
      onPick(blob);
      fill(preview, h('img', { src:URL.createObjectURL(blob), alt:'New cover photo (saved with the story)' }));
    } catch(err){ toast(err.message, { tone:'bad' }); }
    e.target.value = '';
  } } });
  const choose = h('button', { class:'btn', type:'button', disabled:!canEdit, on:{ click:() => input.click() } }, s?.hasImage ? 'Change photo' : 'Choose photo');
  const remove = s?.hasImage && canEdit ? h('button', { class:'btn ghost', type:'button', on:{ click:async () => {
    if (!await confirmDialog({ title:'Remove the cover photo?', text:'The story leaves the website until it has a cover photo again.', confirm:'Remove', danger:true })) return;
    try { await api(`/stories/${s.id}/image/delete`, {}); toast('Photo removed.'); onRemoved(); } catch(err){ toast(err.message, { tone:'bad' }); }
  } } }, 'Remove photo') : null;
  return h('section', { class:'card' }, h('h2', {}, 'Cover photo'),
    h('div', { class:'photo' }, preview, h('div', { class:'actions' }, choose, remove, input)),
    h('div', { class:'form-grid' }, altField),
    h('p', { class:'hint' }, 'Shown on the story card and at the top of the article. A wide (landscape) photo looks best. JPG, PNG or WebP. A story without a cover photo is not shown on the website.'));
}

// writes text into the article box where the cursor is, on its own lines
function insertLine(textarea, line){
  const { selectionStart:a, selectionEnd:b, value } = textarea;
  const before = value.slice(0, a), after = value.slice(b);
  const pre = before && !before.endsWith('\n\n') ? (before.endsWith('\n') ? '\n' : '\n\n') : '';
  const post = after && !after.startsWith('\n\n') ? (after.startsWith('\n') ? '\n' : '\n\n') : '';
  textarea.value = before + pre + line + post + after;
  const at = (before + pre + line).length;
  textarea.focus(); textarea.setSelectionRange(at, at);
}

// "Add a photo to the article": uploads it and writes its line where the cursor is (a saved story only)
function articlePhotoButton(s, textarea, { canEdit }){
  const input = h('input', { type:'file', accept:'image/jpeg,image/png,image/webp', class:'sr', on:{ change:async e => {
    const file = e.target.files[0]; if (!file) return;
    e.target.value = '';
    try {
      const blob = await shrinkPhoto(file);
      const { photoId } = await api(`/stories/${s.id}/photos`, blob);
      insertLine(textarea, `![${file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ')}](photo:${photoId})\n^ `);
      toast('Photo added. Change the words in [ ] to say what it shows, write a caption after ^ (or delete that line), then save.', { ms:8000 });
    } catch(err){ toast(err.message, { tone:'bad' }); }
  } } });
  return h('span', {}, h('button', { class:'btn small', type:'button', disabled:!canEdit || !s,
    title:s ? '' : 'Save the story first', on:{ click:() => input.click() } }, '+ Add a photo to the article'), input);
}

const FORMAT_HELP = [
  ['Empty line', 'starts a new paragraph'],
  ['## Heading', 'a section heading'],
  ['- item', 'a bullet point (one per line)'],
  ['1. step', 'a numbered step'],
  ['> text', 'a highlighted note'],
  ['=> Button text | product-details.html?id=liver', 'a button (inside the note above it)'],
  ['![what it shows](photo:12)', 'a photo (use the button to add one)'],
  ['^ caption', 'a caption under the photo above it'],
  ['| Week | Focus |', 'a table row (the first row is the heading)'],
  ['Q: question  then  A: answer', 'a question that opens to show its answer'],
  ['~ text', 'small print, like a closing disclaimer'],
  ['**bold**  [link](https://…)', 'bold words and links inside any line']
];

export async function renderForm(view, { id, admin, go }){
  const creating = !id;
  const back = h('a', { class:'back', href:'#/stories' }, '← Stories');
  fill(view, back, loading());
  let s = null, products = [], others = [];
  try {
    [s, { products }, { stories:others }] = await Promise.all([
      creating ? null : api(`/stories/${encodeURIComponent(id)}`), api('/products'), api('/stories')]);
  } catch(err){ fill(view, back, problem(err)); return; }
  const isOwner = admin.role === 'owner';
  const inputs = {};
  let cover = null;
  const lock = { disabled:!isOwner };
  const f = (name, label, { value, ...extra } = {}) => field({ name, label, value:s?.[name] ?? value ?? '', ...lock, ...extra }, inputs);
  const categories = [...new Set(others.map(x => x.category))];
  const productOptions = [['', 'None'], ...products.filter(p => p.status === 'active' || p.id === s?.productId).map(p => [p.id, p.name])];

  const errorEl = h('p', { class:'form-error', role:'alert', hidden:true });
  const save = h('button', { class:'btn primary', type:'submit', disabled:!isOwner }, creating ? 'Add story' : 'Save changes');

  const bodyField = f('body', 'Article', { type:'textarea', rows:22, required:true, class:'span-2',
    placeholder:'Write the article here.\n\nLeave an empty line between paragraphs.\n\n## A section heading\n\n- a bullet point\n- another one\n\n> A highlighted note' });

  const form = h('form', { novalidate:true, class:'stack', on:{ submit:async e => {
    e.preventDefault();
    clearErrors(form); errorEl.hidden = true; save.disabled = true;
    try {
      let saved = creating ? await api('/stories', readValues(inputs)) : await api(`/stories/${s.id}`, readValues(inputs));
      if (cover) saved = await api(`/stories/${saved.id}/image`, cover);
      toast(saved.onWebsite ? (creating ? 'Story added to the website.' : 'Saved.')
        : saved.status === 'hidden' ? 'Saved. It is hidden from the website.' : 'Saved. Add a cover photo to show it on the website.');
      if (creating) go(`#/stories/${saved.id}`); else renderForm(view, { id:saved.id, admin, go });
    } catch(err){ showError(err, inputs, errorEl); }
    finally { save.disabled = !isOwner; }
  } } },
    !isOwner ? h('p', { class:'note warn' }, 'Only an owner can add or change stories.') : null,
    h('section', { class:'card' }, h('h2', {}, 'Story'), h('div', { class:'form-grid' },
      f('title', 'Title', { required:true, class:'span-2', placeholder:'Five habits your liver will thank you for' }),
      f('category', 'Category', { required:true, suggestions:categories, help:'Stories with the same category share a tab on the Stories page.' }),
      f('date', 'Date shown', { type:'date', value:today() }),
      f('excerpt', 'Summary for the story card', { type:'textarea', rows:3, class:'span-2', help:'Leave empty to use the start of the article.' }),
      f('minutes', 'Reading time (minutes)', { type:'number', min:1, max:120, step:1, inputMode:'numeric', help:'Leave empty to work it out from the article.' }),
      f('productId', 'Product shown beside it', { type:'select', options:productOptions, help:'Readers can add it to their bag from the story.' }),
      f('status', 'On the website', { type:'select', options:[['published', 'Shown'], ['hidden', 'Hidden: off the website']], value:'published' }))),
    h('section', { class:'card' },
      h('div', { class:'card-head' }, h('h2', {}, 'Article'), articlePhotoButton(s, inputs.body, { canEdit:isOwner })),
      creating ? h('p', { class:'hint' }, 'Photos can be added to the article once the story is saved.') : null,
      h('div', { class:'form-grid' }, bodyField),
      h('details', { class:'table-toggle' }, h('summary', {}, 'How to format the article'),
        h('dl', { class:'kv' }, FORMAT_HELP.flatMap(([code, what]) => [h('dt', { class:'mono' }, code), h('dd', {}, what)])))),
    coverSection(s, {
      canEdit:isOwner, onPick:blob => { cover = blob; }, onRemoved:() => renderForm(view, { id, admin, go }),
      altField:f('coverAlt', 'What the photo shows', { class:'span-2', placeholder:'A cup of tulsi tea', help:'Read out to people who cannot see the photo.' })
    }),
    errorEl,
    h('div', { class:'actions' }, save,
      s?.onWebsite ? h('a', { class:'btn ghost', href:`${SITE}#${encodeURIComponent(s.id)}`, target:'_blank', rel:'noopener' }, 'View on the website ↗') : null,
      !creating && isOwner ? h('button', { class:'btn danger', type:'button', on:{ click:async () => {
        if (!await confirmDialog({ title:`Delete “${s.title}”?`, text:'It is removed from the website for good, with its photos. To take it off the website for now, set it to Hidden instead.', confirm:'Delete', danger:true })) return;
        try { await api(`/stories/${s.id}/delete`, {}); toast('Deleted.'); go('#/stories'); } catch(err){ toast(err.message, { tone:'bad' }); }
      } } }, 'Delete story') : null));

  fill(view, back, pageHead(creating ? 'Add a story' : s.title, creating ? 'It shows on the Stories page once it is saved as Shown with a cover photo.' : `Website address: stories.html#${s.id}`), form);
}
