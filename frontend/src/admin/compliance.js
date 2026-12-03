// Licences & certificates: what the business holds (FSSAI, GST, AYUSH, GMP, lab reports, …), when each expires, and
// the document itself (private: only signed-in staff can open it). The panel warns 60 days before expiry.
// Everyone can see them; owners add, change, upload and delete.
import { api, badge, confirmDialog, date, empty, fill, formDialog, h, loading, openFile, pageHead, problem, shortName, table, toast, uploadFile } from './lib.js';

const FILTERS = [['all', 'All'], ['expired', 'Expired'], ['expiring', 'Expiring soon'], ['valid', 'Valid'], ['no_expiry', 'No expiry']];
const SUGGEST = ['FSSAI licence', 'GST registration', 'AYUSH manufacturing licence', 'GMP certificate', 'ISO 9001:2015', 'MSME / Udyam registration', 'Trade mark registration', 'Lab test report (COA)'];

function statusBadge(c){
  if (c.status === 'expired') return badge(`Expired ${-c.daysLeft} ${-c.daysLeft === 1 ? 'day' : 'days'} ago`, 'bad');
  if (c.status === 'expiring') return badge(c.daysLeft === 0 ? 'Expires today' : `${c.daysLeft} ${c.daysLeft === 1 ? 'day' : 'days'} left`, 'wait');
  if (c.status === 'valid') return badge('Valid', 'ok');
  return badge('No expiry');
}

export async function render(view, { admin, onChange }){
  const owner = admin.role === 'owner';
  let data, products = [], filter = 'all';
  const body = h('div', {}, loading());

  const load = async () => {
    [data, products] = await Promise.all([api('/certificates'), api('/products').then(r => r.products || []).catch(() => [])]);
  };
  const reload = async message => { if (message) toast(message); await load(); draw(); onChange?.(); };
  const names = () => Object.fromEntries(products.map(p => [p.id, shortName(p.name)]));

  const edit = c => formDialog({
    title:c ? `Change ${c.name}` : 'Add a licence or certificate',
    text:c ? null : 'Add the documents the business holds to get a reminder 60 days before each one expires.',
    fields:[
      { name:'name', label:'Name', required:true, value:c?.name, suggestions:SUGGEST, placeholder:'e.g. FSSAI licence' },
      { name:'kind', label:'Type', type:'select', value:c?.kind || 'licence', options:Object.entries(data.kinds) },
      { name:'number', label:'Number', value:c?.number, placeholder:'Licence or certificate number' },
      { name:'issuer', label:'Issued by', value:c?.issuer, placeholder:'e.g. FSSAI, Government of India' },
      { name:'issuedOn', label:'Issued on', type:'date', value:c?.issuedOn || '' },
      { name:'expiresOn', label:'Expires on', type:'date', value:c?.expiresOn || '', help:'Leave empty if it does not expire.' },
      { name:'products', label:'Applies to', type:'checks', value:c?.products || [], options:products.map(p => [p.id, shortName(p.name)]), help:'Leave all unticked when it covers the whole company.' },
      { name:'notes', label:'Notes', type:'textarea', value:c?.notes, placeholder:'e.g. Renew 90 days before expiry' }
    ],
    submit:c ? 'Save' : 'Add',
    onSubmit:v => api(c ? `/certificates/${c.id}` : '/certificates', v)
  }).then(r => r && reload(c ? 'Saved.' : `${r.certificate.name} added.`));

  const upload = c => {
    const input = h('input', { type:'file', accept:'application/pdf,image/jpeg,image/png', hidden:true });
    input.addEventListener('change', async () => {
      const file = input.files[0];
      input.remove();
      if (!file) return;
      if (file.size > 5 * 1024 * 1024) { toast('That file is too big. The largest is 5 MB.', { tone:'bad' }); return; }
      try { await uploadFile(`/certificates/${c.id}/document`, file); reload(`Document saved for ${c.name}.`); }
      catch(err){ toast(err.message, { tone:'bad' }); }
    });
    document.body.append(input);
    input.click();
  };

  const remove = async c => {
    if (!await confirmDialog({ title:`Delete ${c.name}?`, text:'Its document is deleted too. This cannot be undone.', confirm:'Delete', danger:true })) return;
    try { await api(`/certificates/${c.id}/delete`, {}); reload(`${c.name} deleted.`); } catch(err){ toast(err.message, { tone:'bad' }); }
  };

  const open = async c => { try { await openFile(`/certificates/${c.id}/document`); } catch(err){ toast(err.message, { tone:'bad' }); } };

  const columns = () => [
    { title:'Name', cell:c => [h('b', {}, c.name), h('span', { class:'sub' }, [data.kinds[c.kind], c.number, c.issuer].filter(Boolean).join(' · '))] },
    { title:'Applies to', class:'hide-narrow', cell:c => c.products.length ? c.products.map(id => names()[id] || id).join(', ') : h('span', { class:'faint' }, 'Whole company') },
    { title:'Issued', class:'hide-narrow nowrap', cell:c => c.issuedOn ? date(c.issuedOn) : '—' },
    { title:'Expires', class:'nowrap', cell:c => [c.expiresOn ? date(c.expiresOn) : '—', h('span', { class:'sub' }, statusBadge(c))] },
    { title:'Document', cell:c => [
      c.document ? h('button', { class:'link', type:'button', on:{ click:() => open(c) } }, `Open ${c.document.type === 'application/pdf' ? 'PDF' : 'image'}`) : h('span', { class:'faint' }, 'None'),
      owner ? h('button', { class:'link small-link', type:'button', on:{ click:() => upload(c) } }, c.document ? 'Replace' : 'Upload') : null] },
    { title:'', class:'right nowrap', cell:c => owner ? [
      h('button', { class:'btn small', type:'button', on:{ click:() => edit(c) } }, 'Change'), ' ',
      h('button', { class:'btn small ghost', type:'button', on:{ click:() => remove(c) } }, 'Delete')] : null }
  ];

  function draw(){
    const counts = { all:data.certificates.length };
    for (const c of data.certificates) counts[c.status] = (counts[c.status] || 0) + 1;
    const list = data.certificates.filter(c => filter === 'all' || c.status === filter);
    fill(body,
      h('nav', { class:'tabs', 'aria-label':'Status' }, FILTERS.map(([k, label]) => h('a', {
        href:'#/compliance', 'aria-current':k === filter ? 'page' : null, on:{ click:e => { e.preventDefault(); filter = k; draw(); } }
      }, label, h('em', {}, counts[k] || 0)))),
      list.length ? table(columns(), list)
        : empty(data.certificates.length ? 'Nothing with this status.' : 'No licences or certificates yet. Add your FSSAI licence, GST registration and any GMP or ISO certificates to get reminders before they expire.'));
  }

  fill(view,
    pageHead('Licences & certificates', 'What the business holds, with a reminder 60 days before each one expires. Documents are private to staff.',
      owner ? h('button', { class:'btn primary', type:'button', on:{ click:() => edit(null) } }, '+ Add') : null),
    body);
  try { await load(); draw(); } catch(err){ fill(body, problem(err)); }
}
