// The logged-in customer's account.
//   GET  /api/me                              -> { user, login, emailLogin }   user is null when logged out;
//                                             login: 'twilio' | 'test' | null (off); emailLogin: codes by email work too
//   POST /api/me                              { name, email, gender } -> { user }   email: unchanged or '' (a new one
//                                             is verified first, below)
//   POST /api/me/email/code                   { email } -> { to, resendIn, testCode? }   emails a 6-digit code to it
//   POST /api/me/email/verify                 { email, code } -> { user }   saves the email as verified
//   POST /api/me/addresses                    address -> { user }    (up to 10; the first one is the default)
//   POST /api/me/addresses/:id                address -> { user }
//   POST /api/me/addresses/:id/delete         -> { user }
//   POST /api/me/addresses/:id/default        -> { user }
import { Router } from 'express';
import { requireCustomer } from '../auth/auth.middleware.js';

function customersRoutes({ customers, emailVerification, loginMode, emailLogin }){
  const r = Router();

  r.get('/me', async (req, res) => {
    res.json({ user:req.customer ? await customers.account(req.customer) : null, login:loginMode, emailLogin });
  });

  r.post('/me', requireCustomer, async (req, res) => {
    res.json({ user:await customers.updateProfile(req.customer, req.body) });
  });

  r.post('/me/email/code', requireCustomer, async (req, res) => {
    res.json(await emailVerification.sendCode(req.customer, req.body, req.ip));
  });

  r.post('/me/email/verify', requireCustomer, async (req, res) => {
    res.json({ user:await customers.account(await emailVerification.confirm(req.customer, req.body)) });
  });

  r.post('/me/addresses', requireCustomer, async (req, res) => {
    res.json({ user:await customers.addAddress(req.customer, req.body) });
  });

  r.post('/me/addresses/:id', requireCustomer, async (req, res) => {
    res.json({ user:await customers.editAddress(req.customer, req.params.id, req.body) });
  });

  r.post('/me/addresses/:id/delete', requireCustomer, async (req, res) => {
    res.json({ user:await customers.removeAddress(req.customer, req.params.id) });
  });

  r.post('/me/addresses/:id/default', requireCustomer, async (req, res) => {
    res.json({ user:await customers.makeDefault(req.customer, req.params.id) });
  });

  return r;
}

export { customersRoutes };
