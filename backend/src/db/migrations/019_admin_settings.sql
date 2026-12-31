-- Settings changed in the admin panel. 'login_code:<admin id>' ('on' or 'off'): is that account asked for the emailed
-- code at sign-in (admin-login-code.js); no row means off.
CREATE TABLE IF NOT EXISTS admin_settings (
  key         text        PRIMARY KEY,
  value       text        NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
