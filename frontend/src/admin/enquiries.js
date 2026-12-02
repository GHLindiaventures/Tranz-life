// Enquiries: general messages submitted from the website's Contact form.
import { ago, api, badge, dateTime, empty, fill, h, loading, num, pageHead, pager, plural, problem, toast } from './lib.js';

const TABS = [['new', 'New'], ['handled', 'Handled'], ['spam', 'Spam'], ['all', 'All']];
const STATUS = { new:['New', 'wait'], handled:['Handled', 'ok'], spam:['Spam', 'bad'] };

function setStatus(id, status, done, { className = 'btn small' } = {}){
  return h('button', {
    class:className, type:'button',
    on:{ click:async e => {
      e.target.disabled = true;
      try { await api(`/enquiries/${id}`, { status }); toast('Updated.'); done(); }
      catch(err){ toast(err.message, { tone:'bad' }); e.target.disabled = false; }
    } }
  }, status === 'handled' ? 'Mark handled' : status === 'spam' ? 'Mark spam' : 'Reopen');
}

const dot = () => h('span', { class:'ticket-dot', 'aria-hidden':'true' }, '·');

function card(e, refresh){
  const [label, tone] = STATUS[e.status] || [e.status, ''];
  const subject = `Re: ${e.topic || 'Your message to TranzLife'}`;
  const gmailBody = e.message ? `\n\n---\n${e.message}` : '';
  const mailHref = e.email ? `mailto:${encodeURIComponent(e.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(gmailBody)}` : '';

  return h('article', { class:`card ticket-card${e.status === 'new' ? ' is-open' : e.status === 'spam' ? ' is-spam' : ''}` },
    h('header', { class:'ticket-head' },
      h('div', { class:'ticket-title-row' },
        h('strong', { class:'ticket-topic' }, e.topic || 'General enquiry')),
      h('div', { class:'ticket-status-wrap' },
        badge(label, tone),
        h('span', { class:'faint small', title:dateTime(e.createdAt) }, ago(e.createdAt)))),

    h('div', { class:'ticket-context' },
      h('b', {}, e.name),
      dot(),
      e.email ? h('a', { class:'link', href:mailHref }, e.email) : h('span', {}, 'No email provided'),
      e.handledAt ? [dot(), h('span', { class:'faint' }, `${e.status === 'spam' ? 'Marked spam' : 'Handled'} by ${e.handledBy || 'staff'} · ${dateTime(e.handledAt)}`)] : null),

    e.message ? h('p', { class:'ticket-msg' }, e.message) : null,

    h('footer', { class:'ticket-foot' },
      h('div', { class:'ticket-foot-main' },
        e.email && e.status !== 'spam' ? h('a', { class:`btn small${e.status === 'new' ? ' primary' : ''}`, href:mailHref }, 'Reply ↗') : null,
        e.status !== 'handled' ? setStatus(e.id, 'handled', refresh) : null,
        e.status !== 'new' ? setStatus(e.id, 'new', refresh) : null),
      h('div', { class:'ticket-foot-links' },
        e.status !== 'spam' ? setStatus(e.id, 'spam', refresh, { className:'btn small ghost subtle-danger' }) : null)));
}

export async function render(view, { params, alerts }){
  const state = {
    status: params.get('status') || 'new',
    q: params.get('q') || '',
    page: Number(params.get('page')) || 1
  };
  const qs = (next = {}) => {
    const s = next.status ?? state.status, q = next.q ?? state.q, n = next.page ?? state.page;
    return new URLSearchParams({ status:s, ...(q ? { q } : {}), ...(n > 1 ? { page:n } : {}) }).toString();
  };

  const tabs = h('nav', { class:'tabs', 'aria-label':'Enquiry status' });
  let typing = 0, reqSeq = 0;
  const runSearch = (immediate = false) => {
    clearTimeout(typing);
    clearBtn.hidden = !search.value;
    const apply = () => { state.q = search.value.trim(); state.page = 1; load(); };
    if (immediate || !search.value.trim()) apply();
    else typing = setTimeout(apply, 300);
  };
  const search = h('input', {
    type:'search', value:state.q,
    placeholder:'Search name, email, topic…',
    'aria-label':'Search enquiries',
    on:{ input:() => runSearch(), search:() => runSearch(true) }
  });
  const clearBtn = h('button', {
    class:'btn small ghost', type:'button', hidden:!state.q,
    on:{ click:() => { clearTimeout(typing); search.value = ''; state.q = ''; state.page = 1; clearBtn.hidden = true; load(); search.focus(); } }
  }, 'Clear');

  const body = h('div', { class:'stack' }, loading('Loading enquiries…'));
  fill(view,
    pageHead('Enquiries', 'General messages from the website Contact form.'),
    h('div', { class:'inbox-bar' },
      tabs,
      h('div', { class:'inbox-search' }, search, clearBtn)),
    body);

  async function load(){
    const seq = ++reqSeq;
    const queryStr = qs();
    history.replaceState(null, '', `#/enquiries${queryStr ? `?${queryStr}` : ''}`);
    clearBtn.hidden = !state.q && !search.value;
    let data;
    try { data = await api(`/enquiries?${queryStr}`); }
    catch(err){ if (seq === reqSeq) fill(body, problem(err)); return; }
    if (seq !== reqSeq) return;

    fill(tabs, TABS.map(([k, label]) =>
      h('a', {
        href:`#/enquiries?${qs({ status:k, page:1 })}`,
        'aria-current': state.status === k ? 'page' : null,
        on:{ click:ev => { ev.preventDefault(); state.status = k; state.page = 1; load(); } }
      }, label, h('em', {}, num(data.counts[k] || 0)))));

    const refresh = async () => { await load(); alerts?.(); };

    fill(body,
      data.enquiries.length
        ? data.enquiries.map(e => card(e, refresh))
        : empty(state.q ? 'No enquiries match this search.' : state.status === 'new' ? 'Nothing new in the inbox.' : 'No enquiries here.'),
      data.total ? h('div', { class:'inbox-foot' },
        h('span', { class:'faint small' }, `${plural(data.total, 'enquiry', 'enquiries')}`),
        pager(data.page, data.pages, n => { state.page = n; load(); view.scrollIntoView(); })) : null);
  }

  await load();
}
