// Enquiries: messages from the website's contact form. Reply by email, then mark each one handled (or spam).
import { ago, api, badge, dateTime, empty, fill, h, loading, num, pageHead, pager, plural, problem, toast } from './lib.js';

const TABS = [['new', 'New'], ['handled', 'Handled'], ['spam', 'Spam'], ['all', 'All']];
const STATUS = { new:['New', 'wait'], handled:['Handled', 'ok'], spam:['Spam', ''] };

function replyLink(e){
  const subject = encodeURIComponent(`Re: ${e.topic || 'Your message to TranzLife'}`);
  const quoted = e.message ? `\n\n---\nYou wrote:\n${e.message}` : '';
  const body = encodeURIComponent(`Hi ${e.name.split(' ')[0]},\n\n${quoted}`);
  return h('a', { class:'btn small primary', href:`mailto:${e.email}?subject=${subject}&body=${body}` }, 'Reply by email');
}

export async function render(view, { params, onChange }){
  const state = { status:params.get('status') || 'new', q:params.get('q') || '', page:Number(params.get('page')) || 1 };
  const tabs = h('nav', { class:'tabs', 'aria-label':'Enquiry status' });
  const results = h('div', {}, loading());

  async function setStatus(e, status){
    try {
      await api(`/enquiries/${e.id}`, { status });
      toast(status === 'handled' ? `Marked handled: ${e.name}.` : status === 'spam' ? 'Moved to spam.' : 'Moved back to new.');
      onChange?.();
      load();
    } catch(err){ toast(err.message, { tone:'bad' }); }
  }

  function card(e){
    const [label, tone] = STATUS[e.status];
    return h('article', { class:`card enquiry ${e.status}` },
      h('header', {},
        h('div', {}, h('b', {}, e.name), h('a', { class:'link', href:`mailto:${e.email}` }, e.email)),
        h('div', { class:'enquiry-meta' }, e.topic ? badge(e.topic, 'info') : null, badge(label, tone),
          h('span', { class:'faint', title:dateTime(e.createdAt) }, ago(e.createdAt)))),
      h('p', { class:'enquiry-text' }, e.message || h('span', { class:'faint' }, '(no message)')),
      e.handledAt ? h('p', { class:'faint small' }, `${e.status === 'spam' ? 'Marked spam' : 'Handled'} by ${e.handledBy || 'staff'}, ${dateTime(e.handledAt)}`) : null,
      h('div', { class:'actions' },
        e.status !== 'spam' ? replyLink(e) : null,
        e.status !== 'handled' ? h('button', { class:'btn small', type:'button', on:{ click:() => setStatus(e, 'handled') } }, 'Mark handled') : null,
        e.status !== 'spam' ? h('button', { class:'btn small ghost', type:'button', on:{ click:() => setStatus(e, 'spam') } }, 'Spam') : null,
        e.status !== 'new' ? h('button', { class:'btn small ghost', type:'button', on:{ click:() => setStatus(e, 'new') } }, 'Move to new') : null));
  }

  async function load(){
    const qs = new URLSearchParams({ status:state.status, ...(state.q ? { q:state.q } : {}), ...(state.page > 1 ? { page:state.page } : {}) }).toString();
    history.replaceState(null, '', `#/enquiries?${qs}`);
    let d;
    try { d = await api(`/enquiries?${qs}`); } catch(err){ fill(results, problem(err)); return; }
    fill(tabs, TABS.map(([k, label]) => h('a', { href:`#/enquiries?status=${k}`, 'aria-current':k === state.status ? 'page' : null,
      on:{ click:ev => { ev.preventDefault(); state.status = k; state.page = 1; load(); } } }, label, h('em', {}, num(d.counts[k] || 0)))));
    fill(results,
      d.enquiries.length ? h('div', { class:'stack' }, d.enquiries.map(card))
        : empty(state.q ? 'No enquiries match this search.' : state.status === 'new' ? 'No new enquiries. Messages from the contact form on the website arrive here.' : 'Nothing here.'),
      h('p', { class:'pager faint' }, d.total ? plural(d.total, 'enquiry', 'enquiries') : null),
      pager(state.page, d.pages, page => { state.page = page; load(); }));
  }

  let typing = 0;
  const search = h('input', { type:'search', value:state.q, placeholder:'Name, email, topic or message',
    on:{ input:e => { clearTimeout(typing); typing = setTimeout(() => { state.q = e.target.value.trim(); state.page = 1; load(); }, 350); } } });

  fill(view,
    pageHead('Enquiries', 'Messages sent from the contact form on the website.'),
    tabs,
    h('div', { class:'filters' }, h('label', { class:'field' }, h('span', {}, 'Search'), search)),
    results);
  await load();
}
