// Staff accounts for the admin panel: signing in, the first owner, and the Team page (owners add staff, change
// roles, switch accounts off, reset passwords and delete accounts). The SQL is in admins.repo.js.
//
// The first owner: while there are no accounts at all, signing in with ADMIN_EMAIL (or nothing, when it is not set)
// and ADMIN_PASSWORD creates the owner account. After that the passwords live in the database only.
import { badRequest, conflict, notFound, unauthorized, unavailable } from '../../lib/errors.js';
import { sameSecret } from '../../lib/http.js';
import { validEmail } from '../../lib/shared.js';
import { endAdminSessions, startSession } from '../auth/sessions.js';
import * as repo from './admins.repo.js';
import { checkPassword, hashPassword, passwordProblem } from './passwords.js';

const ROLES = ['owner', 'staff'];
const RECORD_ID = /^[1-9]\d{0,18}$/;
const tidy = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

// Ensures the configured first owner exists in the database before any manual login, while the table is empty.
async function syncFirstOwner(db, { email, password } = {}, log = console){
  if (!password || await repo.countAdmins(db) > 0) return null;
  const targetEmail = tidy(email, 200).toLowerCase() || 'owner';
  const created = await repo.insertAdmin(db, {
    email:targetEmail, name:'Owner', role:'owner', passwordHash:await hashPassword(password)
  });
  if (created) log.info(`[admin] first owner account synced (${targetEmail})`);
  return created;
}

function createAdminService({ db, firstOwner, log = console }){
  // a hash to check against when the email is unknown, so a wrong email takes as long as a wrong password
  const decoy = hashPassword('decoy password for unknown emails');

  // creates the owner from the settings, when there are no accounts yet and those settings were typed
  async function createFirstOwner(email, password){
    if (!firstOwner.password || email !== firstOwner.email || !sameSecret(password, firstOwner.password)) return;
    await syncFirstOwner(db, { email, password:firstOwner.password }, log);
  }

  // { email, password } -> the staff member, when both are right and the account is on. An empty email means the first
  // owner. This alone does not sign anyone in: see completeSignIn (after the emailed code, when it is asked for).
  async function authenticate(emailInput, passwordInput){
    const email = tidy(emailInput, 200).toLowerCase() || firstOwner.email;
    const password = String(passwordInput ?? '');
    if (!firstOwner.password && await repo.countAdmins(db) === 0) throw unavailable('The admin panel is not set up: set ADMIN_PASSWORD on the server.');
    await createFirstOwner(email, password);
    const found = await repo.findAdminForSignIn(db, email);
    const ok = await checkPassword(password, found ? found.passwordHash : await decoy);
    if (!found || !ok){
      log.warn(`[admin] failed sign-in for "${email}"`);
      throw unauthorized('Wrong email or password.');
    }
    if (!found.admin.active) throw unauthorized('This account is switched off. Ask the shop owner.');
    return found.admin;
  }

  // an account by id, when it is still switched on (the emailed code is checked a moment after the password was)
  async function activeAdmin(id){
    const admin = RECORD_ID.test(id || '') ? await repo.findAdminById(db, id) : null;
    if (!admin?.active) throw unauthorized('This account is switched off. Ask the shop owner.');
    return admin;
  }

  // starts the session -> { token, expiresAt, admin }
  async function completeSignIn(admin){
    await repo.recordAdminLogin(db, admin.id);
    const { token, maxAgeMs } = await startSession(db, 'admin', admin.id);
    log.info(`[admin] ${admin.name} signed in`);
    return { token, expiresAt:Date.now() + maxAgeMs, admin };
  }

  // { email, password } -> { token, expiresAt, admin }, without the emailed code (used when the code is switched off)
  async function signIn(emailInput, passwordInput){
    return completeSignIn(await authenticate(emailInput, passwordInput));
  }

  async function changeOwnPassword(admin, current, next, token){
    if (!await checkPassword(String(current ?? ''), await repo.passwordHashOf(db, admin.id))) throw badRequest('Your current password is not right.');
    const problem = passwordProblem(next);
    if (problem) throw badRequest(problem);
    await repo.setPasswordHash(db, admin.id, await hashPassword(next));
    await endAdminSessions(db, admin.id, token); // signs out their other devices
    return { ok:true };
  }

  // ---------- the Team page (owners) ----------
  const team = () => repo.listAdmins(db);

  // keptEmail: the account's current sign-in, which may stay as it is (the first owner's can be just "owner")
  function checkDetails(input, keptEmail = null){
    const name = tidy(input.name, 60), email = tidy(input.email, 200).toLowerCase(), role = String(input.role ?? '');
    if (name.length < 2) throw badRequest('Enter their name.');
    if (email !== keptEmail && !validEmail(email)) throw badRequest('Enter a valid email address.');
    if (!ROLES.includes(role)) throw badRequest('Choose owner or staff.');
    return { name, email, role };
  }

  async function addStaff(input){
    const details = checkDetails(input);
    const problem = passwordProblem(input.password);
    if (problem) throw badRequest(problem);
    const created = await repo.insertAdmin(db, { ...details, passwordHash:await hashPassword(input.password) });
    if (!created) throw conflict('email_taken', 'Someone on the team already uses this email.');
    log.info(`[admin] ${created.name} (${created.role}) added`);
    return created;
  }

  // changes name, email, role, active and (when given) the password, which signs that account out everywhere (except
  // the owner's own session, when they reset their own). Keeps at least one active owner, and nobody can switch off
  // or demote their own account.
  async function updateStaff(actor, id, input, actorToken = null){
    const current = RECORD_ID.test(id || '') ? await repo.findAdminById(db, id) : null;
    if (!current) throw notFound('That account was not found.');
    const details = checkDetails({ name:input.name ?? current.name, email:input.email ?? current.email, role:input.role ?? current.role }, current.email);
    const active = input.active === undefined ? current.active : input.active === true;
    if (current.id === actor.id && (!active || details.role !== 'owner')) throw conflict('self', 'You cannot switch off or demote your own account.');
    const losesOwner = current.role === 'owner' && current.active && (details.role !== 'owner' || !active);
    if (losesOwner && await repo.countActiveOwners(db) <= 1) throw conflict('last_owner', 'The shop needs at least one active owner.');
    if (await repo.emailTaken(db, details.email, id)) throw conflict('email_taken', 'Someone on the team already uses this email.');
    if (input.password){
      const problem = passwordProblem(input.password);
      if (problem) throw badRequest(problem);
      await repo.setPasswordHash(db, id, await hashPassword(input.password));
    }
    const updated = await repo.updateAdmin(db, id, { ...details, active });
    if (!active || input.password) await endAdminSessions(db, id, id === actor.id ? actorToken : null);
    return updated;
  }

  // deletes an account for good and signs it out everywhere. Never your own, and never the last active owner.
  async function removeStaff(actor, id){
    const current = RECORD_ID.test(id || '') ? await repo.findAdminById(db, id) : null;
    if (!current) throw notFound('That account was not found.');
    if (current.id === actor.id) throw conflict('self', 'You cannot delete your own account.');
    if (current.role === 'owner' && current.active && await repo.countActiveOwners(db) <= 1) throw conflict('last_owner', 'The shop needs at least one active owner.');
    await repo.deleteAdmin(db, current.id);
    log.info(`[admin] ${current.name} (${current.role}) deleted by ${actor.name}`);
    return current;
  }

  return { signIn, authenticate, activeAdmin, completeSignIn, changeOwnPassword, team, addStaff, updateStaff, removeStaff };
}

export { createAdminService, syncFirstOwner };
