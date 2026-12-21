// Who is logged in, shared by every part of the page (the account menu, the checkout, the account page).
//   account            the account API (account-api.js)
//   ready              Promise, settles once the page knows who is logged in
//   currentUser()      the logged-in customer, or null
//   loginMode()        'twilio' | 'test' | 'demo', or null when login is switched off
//   emailLogin()       true when customers can also log in with a code by email
//   loginLabel(user)   how they log in, for showing: "+91 98765 43210" or "asha@example.com"
//   onUser(fn)         calls fn(user) now and after every login, logout or account change; returns an unsubscribe
//   setUser(user)      after logging in or changing the account
import { createAccountApi } from './account-api.js';

const account = createAccountApi();
const listeners = new Set();
let user = null;
let mode = null;
let byEmail = false;

function setUser(next) {
  user = next || null;
  if (user) pendingLogout.set(false);   // signed in again: drop any unfinished sign-out so it can't end this new login
  listeners.forEach((fn) => fn(user));
  return user;
}

// a sign-out the server never got (it was unreachable): finish it before asking who is logged in, so a reload never
// signs the customer back in. Until the server confirms it, the page treats them as logged out.
const PENDING = 'tl_logout_pending';
const pendingLogout = {
  get: () => { try { return localStorage.getItem(PENDING) === '1'; } catch { return false; } },
  set: (on) => { try { on ? localStorage.setItem(PENDING, '1') : localStorage.removeItem(PENDING); } catch { /* storage off */ } }
};
const finishLogout = () => account.logout().then(() => { pendingLogout.set(false); return true; }, () => false);

const ready =
  typeof window !== 'undefined'
    ? (pendingLogout.get() ? finishLogout() : Promise.resolve(true))
        .then((loggedOut) => account.me().then((r) => {
          mode = r.login ?? null;
          byEmail = !!r.emailLogin;
          return setUser(loggedOut ? r.user : null);
        }))
        .catch(() => null)
    : Promise.resolve(null);

const currentUser = () => user;
const loginMode = () => mode;
const emailLogin = () => byEmail;
const loginLabel = (u) => (u?.phone ? `+91 ${u.phone.slice(0, 5)} ${u.phone.slice(5)}` : u?.loginEmail || '');

function onUser(fn) {
  listeners.add(fn);
  fn(user);
  return () => listeners.delete(fn);
}

// Signing out never throws: if the server call fails (e.g. the server is restarting), try once more; if that fails
// too, sign out on this screen anyway and finish it with the server on the next page load (see ready above).
async function logout() {
  try {
    await account.logout();
  } catch {
    await new Promise((r) => setTimeout(r, 800));
    if (!(await finishLogout())) pendingLogout.set(true);   // still failing: finished on the next page load
  } finally {
    setUser(null);
  }
}

export { account, ready, currentUser, loginMode, emailLogin, loginLabel, onUser, setUser, logout };
