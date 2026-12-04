// Order Support: customer help requests raised from My Orders (open / replied / resolved),
// separate from general website enquiries.
import {
  ago, api, badge, copyButton, dateTime, empty, fill, formDialog, h, inr,
  loading, num, pageHead, pager, PAYMENT, plural, problem, STEP, toast
} from './lib.js';

const TABS = [['open', 'Needs reply'], ['replied', 'Replied'], ['resolved', 'Resolved'], ['all', 'All']];
const STATUS = {
  open: ['Waiting for reply', 'wait'],
  replied: ['Replied', 'info'],
  resolved: ['Resolved', 'ok']
};

export function supportStatusBadge(status){
  const [label, tone] = STATUS[status] || [status || 'Open', 'wait'];
  return badge(label, tone);
}

function actionBtn(label, fn, onDone, { className = 'btn small', disabled = false, okText = 'Saved.' } = {}){
  return h('button', {
    class:className, type:'button', disabled,
    on:{ click:async e => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try { await fn(); toast(okText); await onDone(); }
      catch(err){ toast(err.message, { tone:'bad' }); btn.disabled = false; }
    } }
  }, label);
}

export function whatsappLink(t, { ghost = true, plain = false, refText = t.ticketRef ? `Support ticket ${t.ticketRef}` : '' } = {}){
  const digits = String(t.customer?.phone || '').replace(/\D/g, '').slice(-10);
  if (!digits) return null;
  const about = refText ? ` (${refText})` : '';
  const text = `Hi ${t.customer?.name || ''}, regarding your TranzLife order ${t.orderRef}${about}: `;
  return h('a', {
    class: plain ? '' : `btn small${ghost ? ' ghost' : ''}`,
    href:`https://wa.me/91${digits}?text=${encodeURIComponent(text)}`,
    target:'_blank', rel:'noopener'
  }, 'WhatsApp ↗');
}

export function supportActions(t, { onDone, includeWhatsapp = true } = {}){
  const btns = [];
  btns.push(h('button', {
    class:`btn small ${t.status === 'open' ? 'primary' : ''}`, type:'button',
    on:{ click:async () => {
      const saved = await formDialog({
        title: `${t.adminReply ? 'Update reply' : 'Reply'} · ${t.ticketRef}`,
        text: `${t.topicLabel || t.topic} · Order ${t.orderRef}`,
        submit: t.adminReply ? 'Update reply' : 'Send reply',
        fields: [
          {
            name:'reply', type:'textarea', rows:4, required:true,
            label:'Reply to customer (shown in their Order Details & Notifications)',
            value: t.adminReply || '',
            placeholder:'Write a clear update, tracking link, or resolution for the customer…'
          },
          {
            name:'resolve', type:'checkbox',
            label:'Mark this support ticket as resolved',
            value: t.status === 'resolved'
          }
        ],
        onSubmit: async v => api(`/support/${encodeURIComponent(t.ticketRef)}/reply`, { reply:v.reply, resolve:!!v.resolve })
      });
      if (saved){ toast('Reply sent.'); await onDone(); }
    } }
  }, t.adminReply ? 'Update reply…' : 'Reply…'));

  if (t.status !== 'resolved'){
    btns.push(actionBtn(
      'Mark resolved',
      () => api(`/support/${encodeURIComponent(t.ticketRef)}/status`, { status:'resolved' }),
      onDone,
      { okText:'Ticket marked resolved.' }
    ));
  } else {
    btns.push(actionBtn(
      'Reopen',
      () => api(`/support/${encodeURIComponent(t.ticketRef)}/status`, { status:'open' }),
      onDone,
      { okText:'Ticket reopened.' }
    ));
  }

  if (includeWhatsapp){
    const wa = whatsappLink(t, { ghost:true });
    if (wa) btns.push(wa);
  }
  return btns;
}

function ticketCard(t, { onDone }){
  const cust = t.customer || {};
  const wa = whatsappLink(t, { plain:true });
  const stageText = t.orderStatus === 'paid' && t.deliveryStep
    ? (STEP[t.deliveryStep] || t.deliveryStep)
    : t.orderStatus ? (PAYMENT[t.orderStatus]?.label || t.orderStatus) : '';
  const replyMeta = t.resolvedAt
    ? `Resolved · ${dateTime(t.resolvedAt)}`
    : t.repliedAt ? dateTime(t.repliedAt) : '';
  const contactLine = [cust.phone ? `+91 ${cust.phone}` : '', cust.email || ''].filter(Boolean).join(' · ');

  return h('article', { class:`card q-card${t.status === 'open' ? ' is-open' : ''}` },
    h('header', { class:'q-head' },
      h('div', { class:'q-head-l' },
        h('strong', { class:'q-title' }, t.topicLabel || t.topic),
        h('span', { class:'mono q-ref' }, t.ticketRef),
        copyButton(t.ticketRef)),
      h('div', { class:'q-head-r' },
        supportStatusBadge(t.status),
        h('span', { class:'faint small', title:dateTime(t.createdAt) }, ago(t.createdAt)))),

    h('div', { class:'q-grid' },
      h('div', { class:'q-body' },
        t.customerMessage ? h('p', { class:'q-msg' }, t.customerMessage) : h('p', { class:'faint small' }, 'No message body.'),
        t.adminReply ? h('div', { class:'q-reply' },
          h('div', { class:'q-reply-head' },
            h('b', {}, `TranzLife Care · ${t.repliedBy || 'Staff'}`),
            replyMeta ? h('span', {}, replyMeta) : null),
          h('p', {}, t.adminReply)) : (
            t.resolvedAt ? h('p', { class:'q-item-line' }, `Resolved · ${dateTime(t.resolvedAt)}`) : null
          )),

      h('div', { class:'q-meta' },
        h('div', { class:'q-kv' },
          h('small', {}, 'Customer'),
          h('div', { class:'q-kv-line' },
            t.customerId ? h('a', { href:`#/customers/${t.customerId}` }, cust.name || 'Customer') : h('b', {}, cust.name || 'Customer')),
          contactLine ? h('span', { class:'q-kv-sub' }, contactLine) : null),
        h('div', { class:'q-kv' },
          h('small', {}, 'Order'),
          h('div', { class:'q-kv-line' },
            h('a', { class:'mono', href:`#/orders/${t.orderRef}` }, t.orderRef),
            t.orderTotal ? h('span', {}, `· ${inr(t.orderTotal)}`) : null),
          stageText ? h('span', { class:'q-kv-sub' }, stageText) : null))),

    h('footer', { class:'q-foot' },
      h('div', { class:'q-acts' }, ...supportActions(t, { onDone, includeWhatsapp:false })),
      h('div', { class:'q-links' },
        wa,
        h('a', { href:`#/orders/${t.orderRef}` }, 'Open order →'))));
}

export async function render(view, { params, alerts, onChange }){
  const state = {
    status: params.get('status') || 'open',
    q: params.get('q') || '',
    page: Number(params.get('page')) || 1
  };
  const qs = (next = {}) => {
    const s = next.status ?? state.status, q = next.q ?? state.q, n = next.page ?? state.page;
    return new URLSearchParams({ status:s, ...(q ? { q } : {}), ...(n > 1 ? { page:n } : {}) }).toString();
  };

  const tabs = h('nav', { class:'tabs', 'aria-label':'Support status' });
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
    placeholder:'Search ticket, order, customer…',
    'aria-label':'Search support tickets',
    on:{ input:() => runSearch(), search:() => runSearch(true) }
  });
  const clearBtn = h('button', {
    class:'btn small ghost', type:'button', hidden:!state.q,
    on:{ click:() => { clearTimeout(typing); search.value = ''; state.q = ''; state.page = 1; clearBtn.hidden = true; load(); search.focus(); } }
  }, 'Clear');

  const body = h('div', { class:'stack' }, loading('Loading support tickets…'));
  fill(view,
    pageHead('Order Support', 'Help requests submitted by customers from My Orders.'),
    h('div', { class:'inbox-bar' },
      tabs,
      h('div', { class:'inbox-search' }, search, clearBtn)),
    body);

  async function load(){
    const seq = ++reqSeq;
    const queryStr = qs();
    history.replaceState(null, '', `#/support${queryStr ? `?${queryStr}` : ''}`);
    clearBtn.hidden = !state.q && !search.value;
    let data;
    try { data = await api(`/support?${queryStr}`); }
    catch(err){ if (seq === reqSeq) fill(body, problem(err)); return; }
    if (seq !== reqSeq) return;

    fill(tabs, TABS.map(([k, label]) =>
      h('a', {
        href:`#/support?${qs({ status:k, page:1 })}`,
        'aria-current': state.status === k ? 'page' : null,
        on:{ click:ev => { ev.preventDefault(); state.status = k; state.page = 1; load(); } }
      }, label, h('em', {}, num(data.counts[k] || 0)))));

    const refresh = async () => { await load(); alerts?.(); onChange?.(); };

    fill(body,
      data.tickets.length
        ? data.tickets.map(t => ticketCard(t, { onDone:refresh }))
        : empty(state.q ? 'No support tickets match this search.' : state.status === 'open' ? 'Nothing waiting for reply.' : 'No support tickets here.'),
      data.total ? h('div', { class:'inbox-foot' },
        h('span', { class:'faint small' }, `${plural(data.total, 'ticket')}`),
        pager(data.page, data.pages, n => { state.page = n; load(); view.scrollIntoView(); })) : null);
  }

  await load();
}
