// System health: whether each part of the shop is switched on (database, Razorpay, UPI QR, login codes), the
// database and its migrations, how many records there are, and the server.
import { api, badge, dateTime, fill, formDialog, h, loading, num, pageHead, problem, toast, API } from './lib.js';

const TONE = { ok:['Working', 'ok'], wait:['Check', 'wait'], bad:['Action needed', 'bad'] };
const COUNTS = [['orders', 'Orders'], ['customers', 'Customers'], ['products', 'Products'], ['admins', 'Team accounts'], ['enquiries', 'Enquiries'], ['return_requests', 'Returns'], ['order_support', 'Order support'], ['certificates', 'Licences'], ['activity_log', 'Activity entries']];

const size = b => b == null ? 'unknown' : b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.round(b / 1024)} KB`;
function uptime(s){
  const d = Math.floor(s / 86400), hrs = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  return d ? `${d} d ${hrs} h` : hrs ? `${hrs} h ${m} min` : `${m} min`;
}

export async function render(view, { admin } = {}){
  fill(view, pageHead('System health'), loading());
  let s;
  try { s = await api('/system'); } catch(err){ fill(view, pageHead('System health'), problem(err)); return; }
  const problems = s.checks.filter(c => c.tone !== 'ok').length;
  const smtpReady = s.checks.some(c => c.key === 'smtp' && c.on);

  const testEmailBtn = smtpReady && admin?.role === 'owner'
    ? h('button', {
      class:'btn small', type:'button',
      on:{
        click: () => formDialog({
          title:'Send test email',
          text:'Checks your SMTP credentials and sends a sample email.',
          submit:'Send test email',
          fields:[{ name:'to', label:'Send to', type:'email', required:true, value:admin?.email && admin.email.includes('@') ? admin.email : '', placeholder:'you@company.com' }],
          onSubmit: async ({ to }) => {
            const res = await api('/system/test-email', { to });
            toast(`Test email sent to ${res.to}`, { tone:'ok' });
            return res;
          }
        })
      }
    }, 'Send test email')
    : null;

  fill(view,
    pageHead('System health', problems ? `${problems} ${problems === 1 ? 'thing needs' : 'things need'} a look before launch.` : 'Everything is switched on.', testEmailBtn),
    h('section', { class:'card' },
      h('h2', {}, 'Shop features'),
      h('ul', { class:'rows checks-list' }, s.checks.map(c => h('li', {},
        h('span', {}, h('b', {}, c.label), h('small', {}, c.detail)), badge(...TONE[c.tone]))))),
    h('div', { class:'grid-3 section' },
      h('section', { class:'card' }, h('h2', {}, 'Database'),
        h('dl', { class:'kv' },
          h('dt', {}, 'Kind'), h('dd', {}, s.database.kind === 'postgres' ? 'PostgreSQL server' : s.database.kind === 'local' ? 'Built-in (PGlite, on disk)' : s.database.kind),
          h('dt', {}, 'Size'), h('dd', {}, size(s.database.bytes)),
          h('dt', {}, 'Version'), h('dd', {}, s.database.migrations.at(-1)?.name.replace(/\.sql$/, '') || '—'),
          h('dt', {}, 'Updated'), h('dd', {}, dateTime(s.database.migrations.at(-1)?.at))),
        h('details', { class:'table-toggle' }, h('summary', {}, `${s.database.migrations.length} migrations`),
          h('ul', { class:'plain-list' }, s.database.migrations.map(m => h('li', {}, h('span', { class:'mono' }, m.name), ' ', h('small', {}, dateTime(m.at))))))),
      h('section', { class:'card' }, h('h2', {}, 'Records'),
        h('dl', { class:'kv' }, COUNTS.flatMap(([k, label]) => [h('dt', {}, label), h('dd', { class:'num' }, num(s.counts[k]))]))),
      h('section', { class:'card' }, h('h2', {}, 'Server'),
        h('dl', { class:'kv' },
          h('dt', {}, 'API'), h('dd', { class:'mono' }, API),
          h('dt', {}, 'Node.js'), h('dd', {}, s.server.node),
          h('dt', {}, 'Running for'), h('dd', {}, uptime(s.server.uptimeSeconds)),
          h('dt', {}, 'Memory'), h('dd', {}, `${num(s.server.memoryMb)} MB`),
          h('dt', {}, 'Server time'), h('dd', {}, dateTime(s.server.now))))));
}
