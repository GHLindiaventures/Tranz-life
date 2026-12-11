// Products: the list, and the form to add or change one (owners). "Remove" is Hide: the product leaves the website and
// keeps its order history. A product added by mistake (never ordered) can be deleted.
// The six built-in products keep the website's own text and pictures; only their price, visibility, low-stock level,
// barcode and position change here.
import {
  api, badge, clearErrors, confirmDialog, empty, field, fill, h, inr, loading, num, pageHead, problem, readValues,
  SHOP_API, showError, table, toast
} from './lib.js';

const CATEGORIES = [['gummies', 'Gummies'], ['rollon', 'Roll-ons'], ['inhaler', 'Inhaler'], ['liquid', 'Liquid'], ['other', 'Other']];
const CATEGORY = Object.fromEntries(CATEGORIES);
const MAX_PHOTO_SIDE = 1200;

export const photoUrl = p => `${SHOP_API}/products/${encodeURIComponent(p.id)}/image?v=${p.imageVersion}`;

export function productThumb(p){
  if (p.builtIn) return h('span', { class:'thumb', title:'Uses the website’s 3D design' }, '3D');
  if (p.hasImage) return h('img', { class:'thumb', src:photoUrl(p), alt:'' });
  return h('span', { class:'thumb' }, '—');
}

// how the stock reads in one badge
export function stockBadge(p){
  switch (p.stockStatus){
    case 'untracked': return badge('Not counted', '');
    case 'oversold': return badge(`Oversold by ${num(-p.stock)}`, 'bad');
    case 'out': return badge('Sold out', 'bad');
    case 'low': return badge(`Low: ${num(p.available)} left`, 'wait');
    default: return badge(`${num(p.available)} available`, 'ok');
  }
}

// ---------- the list ----------
export async function renderList(view, { admin, go }){
  let show = 'all';
  const results = h('div', {}, loading());
  fill(view,
    pageHead('Products', 'What the website sells. Hidden products are off the website but keep their orders.',
      admin.role === 'owner' ? h('a', { class:'btn primary', href:'#/products/new' }, '+ Add product') : null),
    h('div', { class:'filters' }, h('div', { class:'segmented', role:'group', 'aria-label':'Show' },
      [['all', 'All'], ['active', 'On the website'], ['hidden', 'Hidden']].map(([key, label]) =>
        h('button', { type:'button', 'aria-pressed':String(key === show), on:{ click:e => {
          show = key;
          e.currentTarget.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
          draw();
        } } }, label)))),
    results);

  let products;
  try { ({ products } = await api('/products')); } catch(err){ fill(results, problem(err)); return; }
  function draw(){
    const rows = products.filter(p => show === 'all' || p.status === show);
    fill(results, rows.length ? table([
      { title:'', cell:productThumb },
      { title:'Product', cell:p => [h('a', { class:'link', href:`#/products/${p.id}` }, p.name), h('span', { class:'sub' }, p.size || p.id)] },
      { title:'Category', class:'hide-narrow', cell:p => CATEGORY[p.category] || p.category },
      { title:'Price', class:'right num', cell:p => inr(p.price) },
      { title:'Stock', cell:stockBadge },
      { title:'Website', cell:p => p.status === 'active' ? badge('Shown', 'ok') : badge('Hidden', '') }
    ], rows, p => go(`#/products/${p.id}`)) : empty('No products here.'));
  }
  draw();
}

// ---------- adding and changing one ----------
// the photo made smaller in the browser (at most 1200 px on its longest side) so it uploads quickly
export async function shrinkPhoto(file){
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP photo.');
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = h('canvas', { width:Math.round(bitmap.width * scale), height:Math.round(bitmap.height * scale) });
  const draw = background => {
    const ctx = canvas.getContext('2d');
    if (background){ ctx.fillStyle = background; ctx.fillRect(0, 0, canvas.width, canvas.height); }
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  };
  const blobOf = (type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));
  draw();
  const webp = await blobOf('image/webp', 0.86);
  if (webp?.type === 'image/webp') return webp;
  draw('#ffffff'); // a browser without WebP: JPEG, on white (JPEG has no transparency)
  return blobOf('image/jpeg', 0.86);
}

function photoSection(p, { canEdit, onPick, onRemoved }){
  const preview = h('div', {}, p?.hasImage ? h('img', { src:photoUrl(p), alt:'Product photo' }) : h('span', { class:'thumb' }, 'No photo'));
  const input = h('input', { type:'file', accept:'image/jpeg,image/png,image/webp', class:'sr', on:{ change:async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const blob = await shrinkPhoto(file);
      onPick(blob);
      fill(preview, h('img', { src:URL.createObjectURL(blob), alt:'New photo (saved with the product)' }));
    } catch(err){ toast(err.message, { tone:'bad' }); }
  } } });
  const choose = h('button', { class:'btn', type:'button', disabled:!canEdit, on:{ click:() => input.click() } }, p?.hasImage ? 'Change photo' : 'Choose photo');
  const remove = p?.hasImage && canEdit ? h('button', { class:'btn ghost', type:'button', on:{ click:async () => {
    if (!await confirmDialog({ title:'Remove the photo?', confirm:'Remove', danger:true })) return;
    try { await api(`/products/${p.id}/image/delete`, {}); toast('Photo removed.'); onRemoved(); } catch(err){ toast(err.message, { tone:'bad' }); }
  } } }, 'Remove photo') : null;
  return h('section', { class:'card' }, h('h2', {}, 'Photo'),
    h('div', { class:'photo' }, preview, h('div', { class:'actions' }, choose, remove, input)),
    h('p', { class:'hint' }, 'A square photo on a plain background looks best on the website. JPG, PNG or WebP.'));
}

export async function renderForm(view, { id, admin, go }){
  const creating = !id;
  const back = h('a', { class:'back', href:'#/products' }, '← Products');
  fill(view, back, loading());
  let p = null;
  if (!creating){
    try { p = await api(`/products/${encodeURIComponent(id)}`); } catch(err){ fill(view, back, problem(err)); return; }
  }
  const isOwner = admin.role === 'owner';
  const textLocked = !isOwner || !!p?.builtIn;
  const inputs = {};
  let photo = null;
  const f = (name, label, { value, ...extra } = {}) => field({ name, label, value:p?.[name] ?? value ?? '', ...extra }, inputs);
  const lock = { disabled:textLocked };

  const errorEl = h('p', { class:'form-error', role:'alert', hidden:true });
  const save = h('button', { class:'btn primary', type:'submit', disabled:!isOwner }, creating ? 'Add product' : 'Save changes');

  const form = h('form', { novalidate:true, class:'stack', on:{ submit:async e => {
    e.preventDefault();
    clearErrors(form); errorEl.hidden = true; save.disabled = true;
    const values = readValues(inputs);
    if (p?.builtIn) for (const k of ['name', 'shortName', 'category', 'tag', 'size', 'description', 'ingredients', 'directions']) delete values[k];
    try {
      const saved = creating ? await api('/products', values) : await api(`/products/${p.id}`, values);
      if (photo) await api(`/products/${saved.id}/image`, photo);
      toast(creating ? `${saved.name} added.` : 'Saved.');
      if (creating) go(`#/products/${saved.id}`); else renderForm(view, { id:saved.id, admin, go });
    } catch(err){ showError(err, inputs, errorEl); }
    finally { save.disabled = !isOwner; }
  } } },
    !isOwner ? h('p', { class:'note warn' }, 'Only an owner can add or change products. You can count and change stock on the Inventory page.') : null,
    p?.builtIn ? h('p', { class:'note' }, 'This is one of the six products with a 3D design on the website, so its name, text and pictures are part of the website. Here you can change its price, hide it, and set its low-stock warning.') : null,
    h('section', { class:'card' }, h('h2', {}, 'Details'), h('div', { class:'form-grid' },
      f('name', 'Product name', { ...lock, required:true, class:'span-2', placeholder:'TranzLife Sleep Gummies' }),
      f('shortName', 'Short name', { ...lock, placeholder:'Sleep Gummies', help:'Used where space is tight.' }),
      f('category', 'Category', { ...lock, type:'select', options:CATEGORIES, value:'gummies' }),
      f('tag', 'Tag', { ...lock, placeholder:'Sleep support', help:'The small label on the shop card.' }),
      f('size', 'Pack size', { ...lock, placeholder:'60 gummies' }),
      f('description', 'Description', { ...lock, type:'textarea', rows:4, class:'span-2' }),
      field({ name:'ingredients', label:'Key ingredients (one per line)', type:'textarea', rows:4, value:(p?.ingredients || []).join('\n'), ...lock }, inputs),
      f('directions', 'How to use', { ...lock, type:'textarea', rows:4 }))),
    h('section', { class:'card' }, h('h2', {}, 'Price and website'), h('div', { class:'form-grid' },
      f('price', 'Price (₹, including taxes)', { type:'number', min:1, step:1, required:true, disabled:!isOwner, inputMode:'numeric' }),
      f('status', 'On the website', { type:'select', options:[['active', 'Shown: customers can buy it'], ['hidden', 'Hidden: off the website']], value:'active', disabled:!isOwner }),
      f('sortOrder', 'Position in the shop', { type:'number', step:1, value:100, disabled:!isOwner, help:'Lower numbers come first.' }),
      f('barcode', 'Barcode (EAN)', { inputMode:'numeric', disabled:!isOwner }))),
    h('section', { class:'card' }, h('h2', {}, 'Stock'), h('div', { class:'form-grid' },
      creating ? f('openingStock', 'Units in stock now', { type:'number', min:0, step:1, value:0, inputMode:'numeric', help:'0 shows it as sold out until stock arrives.' })
        : h('div', { class:'field' }, h('span', {}, 'Now'), h('p', {}, stockBadge(p), ' ',
            p.trackStock ? `${num(p.stock)} in stock, ${num(p.held)} held by unpaid orders` : 'Not counted yet, so it never sells out.'),
          h('a', { class:'link', href:'#/inventory' }, 'Change stock on the Inventory page')),
      f('lowStockAt', 'Warn when available falls to', { type:'number', min:0, step:1, value:20, disabled:!isOwner, inputMode:'numeric' }))),
    !p?.builtIn ? photoSection(p, { canEdit:isOwner, onPick:blob => { photo = blob; }, onRemoved:() => renderForm(view, { id, admin, go }) }) : null,
    errorEl,
    h('div', { class:'actions' }, save,
      !creating ? h('a', { class:'btn ghost', href:`#/reviews?product=${encodeURIComponent(p.id)}` }, 'View reviews →') : null,
      !creating && isOwner && !p.builtIn ? h('button', { class:'btn danger', type:'button', on:{ click:async () => {
        if (p.timesOrdered) return toast(`${p.name} has orders, so it is kept for their history. Set it to Hidden instead.`, { tone:'bad', ms:7000 });
        if (!await confirmDialog({ title:`Delete ${p.name}?`, text:'It was never ordered, so it is removed completely.', confirm:'Delete', danger:true })) return;
        try { await api(`/products/${p.id}/delete`, {}); toast('Deleted.'); go('#/products'); } catch(err){ toast(err.message, { tone:'bad' }); }
      } } }, 'Delete product') : null));

  fill(view, back, pageHead(creating ? 'Add a product' : p.name, creating ? 'It shows in the shop as soon as it is saved as Shown.' : `Website id: ${p.id}`), form);
}
