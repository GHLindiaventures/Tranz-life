-- Version 9: a customer's contact email is verified with a 6-digit code sent to it before it is saved.
-- email_verified_at: when the address in `email` was last proven (null: not verified). Customers who log in with their
-- email address proved it at login, so their address counts as verified from the start.
ALTER TABLE customers ADD COLUMN email_verified_at timestamptz;
UPDATE customers SET email_verified_at = created_at WHERE login_email IS NOT NULL AND email = login_email;
