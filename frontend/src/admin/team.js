// Team (owners): everyone who can sign in to the admin panel, adding people, changing roles, switching accounts off
// and resetting passwords. My account: your details and your password.
//   owner  everything: products and prices, refunds, exports, the team
//   staff  orders (payments, packing, shipping, cancelling), customers, stock counts
import { api, badge, clearErrors, dateTime, empty, field, fill, formDialog, h, loading, pageHead, problem, readValues, showError, table, toast } from './lib.js';

const ROLES = [['staff', 'Staff: orders, customers and stock'], ['owner', 'Owner: everything, including products, prices, refunds and the team']];

export async function renderTeam(view, { admin }){
  fill(view, pageHead('Team'), loading());
  let team;
  const load = async () => { ({ team } = await api('/team')); };
  try { await load(); } catch(err){ fill(view, pageHead('Team'), problem(err)); return; }

  const refresh = async message => { toast(message); await load(); draw(); };

  const add = () => formDialog({
    title:'Add someone', text:'Give them their email and this password. They can change the password under My account.',
    fields:[
      { name:'name', label:'Name', required:true },
      { name:'email', label:'Email', type:'email', required:true, autocomplete:'off' },
      { name:'role', label:'Role', type:'select', options:ROLES, value:'staff' },
      { name:'password', label:'Password (at least 12 characters)', type:'text', required:true, autocomplete:'new-password' }
    ],
    submit:'Add', onSubmit:v => api('/team', v)
  }).then(r => r && refresh(`${r.admin.name} can now sign in.`));

  const edit = person => formDialog({
    title:`Change ${person.name}`,
    fields:[
      { name:'name', label:'Name', value:person.name, required:true },
      { name:'email', label:'Email', type:'email', value:person.email, required:true },
      { name:'role', label:'Role', type:'select', options:ROLES, value:person.role, disabled:person.id === admin.id },
      { name:'active', label:'Can sign in', type:'checkbox', value:person.active, disabled:person.id === admin.id },
      { name:'password', label:'New password (leave empty to keep it)', type:'text', autocomplete:'new-password', help:'Setting one signs them out everywhere.' }
    ],
    submit:'Save', onSubmit:v => {
      const body = { name:v.name, email:v.email };
      if (person.id !== admin.id){ body.role = v.role; body.active = v.active; }
      if (v.password) body.password = v.password;
      return api(`/team/${person.id}`, body);
    }
  }).then(r => r && refresh('Saved.'));

  function draw(){
    fill(view,
      pageHead('Team', 'Everyone who can sign in to this admin panel.', h('button', { class:'btn primary', type:'button', on:{ click:add } }, '+ Add someone')),
      team.length ? table([
        { title:'Name', cell:p => [h('b', {}, p.name), p.id === admin.id ? h('span', { class:'sub' }, 'You') : null] },
        { title:'Email', cell:p => p.email },
        { title:'Role', cell:p => badge(p.role === 'owner' ? 'Owner' : 'Staff', p.role === 'owner' ? 'info' : '') },
        { title:'Status', cell:p => p.active ? badge('Active', 'ok') : badge('Switched off', 'bad') },
        { title:'Last sign-in', class:'hide-narrow', cell:p => p.lastLoginAt ? dateTime(p.lastLoginAt) : 'Never' },
        { title:'', cell:p => h('button', { class:'btn small', type:'button', on:{ click:() => edit(p) } }, 'Change') }
      ], team) : empty('Nobody yet.'),
      h('p', { class:'hint' }, 'Owners can do everything. Staff handle orders, customers and stock, but cannot change products or prices, record refunds, export data or manage the team.'));
  }
  draw();
}

export function renderAccount(view, { admin }){
  const inputs = {};
  const errorEl = h('p', { class:'form-error', role:'alert', hidden:true });
  const save = h('button', { class:'btn primary', type:'submit' }, 'Change password');
  const form = h('form', { class:'card section', novalidate:true, on:{ submit:async e => {
    e.preventDefault();
    clearErrors(form); errorEl.hidden = true;
    const v = readValues(inputs);
    if (v.next !== v.again){ errorEl.hidden = false; errorEl.textContent = 'The two new passwords are not the same.'; return; }
    save.disabled = true;
    try {
      await api('/me/password', { current:v.current, next:v.next });
      form.reset(); toast('Password changed. Your other devices are signed out.');
    } catch(err){ showError(err, inputs, errorEl); }
    finally { save.disabled = false; }
  } } },
    h('h2', {}, 'Change your password'),
    h('div', { class:'form-grid' },
      field({ name:'current', label:'Current password', type:'password', autocomplete:'current-password', class:'span-2' }, inputs),
      field({ name:'next', label:'New password (at least 12 characters)', type:'password', autocomplete:'new-password' }, inputs),
      field({ name:'again', label:'New password again', type:'password', autocomplete:'new-password' }, inputs)),
    errorEl, h('div', { class:'actions' }, save));

  fill(view,
    pageHead('My account'),
    h('section', { class:'card' }, h('dl', { class:'kv' },
      h('dt', {}, 'Name'), h('dd', {}, admin.name),
      h('dt', {}, 'Email'), h('dd', {}, admin.email),
      h('dt', {}, 'Role'), h('dd', {}, admin.role === 'owner' ? 'Owner' : 'Staff'))),
    form);
}
