// SSR-safe login dialog store:
//   openLogin({ reason }) -> Promise of the logged-in customer, or null when closed
//   requireLogin(reason)  -> logged-in customer, opening the window first when logged out
const EMPTY_SNAPSHOT = Object.freeze({ isOpen: false, reason: '', sessionId: 0 });

let seq = 0;
let state = EMPTY_SNAPSHOT;
let pendingResolve = null;
const listeners = new Set();

function emit(next) {
  state = next;
  listeners.forEach((fn) => fn());
}

/** Resolves any active login prompt with null when closed or superseded. */
export function resolveLoginPrompt(result = null) {
  const resolve = pendingResolve;
  pendingResolve = null;
  if (state.isOpen) emit({ ...state, isOpen: false });
  resolve?.(result);
}

/** Opens the login dialog modal and resolves with the authenticated user object or null. */
export function openLogin({ reason = '' } = {}) {
  resolveLoginPrompt(null);
  return new Promise((resolve) => {
    pendingResolve = resolve;
    emit({ isOpen: true, reason, sessionId: ++seq });
  });
}

/** Ensures a logged-in customer exists, prompting via openLogin when login is enabled. */
export async function requireLogin(reason) {
  const { currentUser, loginMode, ready } = await import('./account-state.js');
  await ready;
  if (currentUser()) return currentUser();
  return loginMode() ? openLogin({ reason }) : null;
}

export function subscribeLogin(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getLoginSnapshot() {
  return state;
}

export function getLoginServerSnapshot() {
  return EMPTY_SNAPSHOT;
}
