// Notifications on the customer's account page: order lifecycle updates (placed, payment, packed, shipped,
// delivered, cancelled, refunded) with unread indicator and "Mark all as read" backed by the database.
import { toast } from '../../components/toast.js';
import { $ } from '../../utils/dom.js';
import { esc } from '../../utils/html.js';
import { account } from './account-state.js';
import { dayDateTime } from './order-status.js';

const problem = err => `<div class="ac-card ac-empty"><p>${esc(err.message)}</p><button class="ac-btn ghost" type="button" data-retry>Try again</button></div>`;

function itemCard(n){
  return `<a class="ac-card ac-notif${n.unread ? ' unread' : ''}" href="#orders/${esc(n.orderRef)}">
    <div class="ac-notif-top">
      <span class="ac-chip ${esc(n.tone || 'ok')}"><i aria-hidden="true"></i><b>${esc(n.title)}</b>${n.unread ? '<span class="ac-notif-new">New</span>' : ''}</span>
      <small>${esc(dayDateTime(n.at))}</small>
    </div>
    <p class="ac-notif-msg">${esc(n.message)}</p>
    <span class="ac-notif-ref">Order ${esc(n.orderRef)} ›</span>
  </a>`;
}

function paint(main, data, onBadge){
  const list = data.notifications || [], unread = data.unreadCount || 0;
  onBadge?.(unread);
  main.innerHTML = `
    <div class="ac-head-row">
      <h1 class="ac-h">Notifications</h1>
      ${unread ? '<button class="ac-btn ghost sm" type="button" data-mark-read>Mark all as read</button>' : ''}
    </div>` + (list.length
    ? `<div class="ac-list">${list.map(itemCard).join('')}</div>`
    : `<div class="ac-card ac-empty"><h2>No notifications yet</h2><p>Updates when your order is placed, confirmed, shipped, or cancelled will show up here.</p><a class="ac-btn" href="index.html#shop">Shop now</a></div>`);

  const btn = $('[data-mark-read]', main);
  if (!btn) return;
  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.textContent = 'Updating…';
    try {
      const updated = await account.markNotificationsRead();
      toast('All notifications marked as read');
      paint(main, updated, onBadge);
    } catch(err){
      toast(err.message);
      btn.disabled = false; btn.textContent = 'Mark all as read';
    }
  });
}

async function renderNotifications(main, _ref, { onBadge } = {}){
  main.innerHTML = '<h1 class="ac-h">Notifications</h1><p class="ac-loading">Loading notifications…</p>';
  let data;
  try { data = await account.notifications(); }
  catch(err){ main.innerHTML = `<h1 class="ac-h">Notifications</h1>${problem(err)}`; return; }
  paint(main, data, onBadge);
}

export { renderNotifications };
