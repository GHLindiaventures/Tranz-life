-- Version 4: more of the admin panel. The activity log (who changed what), messages sent from the website's contact
-- form, and the licences and certificates the business holds, with their documents.

-- ---------- activity log ----------
-- One row per change made on the admin panel (written by modules/activity). Rows are never edited or deleted from the
-- panel. admin_name is copied in, so the log still reads right after a staff account is renamed or removed.
CREATE TABLE activity_log (
  id          bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  admin_id    uuid        REFERENCES admins (id) ON DELETE SET NULL,
  admin_name  text        NOT NULL DEFAULT '',
  action      text        NOT NULL,                     -- order.confirm, product.update, staff.login, …
  entity      text        NOT NULL,                     -- order, product, stock, staff, enquiry, certificate
  entity_id   text        NOT NULL DEFAULT '',          -- the order number, product id, …
  detail      jsonb       NOT NULL DEFAULT '{}',        -- what was sent (passwords are never kept)
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_log_by_entity ON activity_log (entity, id DESC);

-- ---------- enquiries ----------
-- Messages from the website's contact form. The team marks each one handled (answered) or spam.
CREATE TABLE enquiries (
  id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text        NOT NULL,
  email       text        NOT NULL,
  topic       text        NOT NULL DEFAULT '',
  message     text        NOT NULL DEFAULT '',
  status      text        NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'handled', 'spam')),
  handled_by  text        NOT NULL DEFAULT '',
  handled_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX enquiries_by_status ON enquiries (status, created_at DESC);

-- ---------- licences and certificates ----------
-- What the business holds (FSSAI, GST, AYUSH, GMP, lab reports, …) and when each expires. The panel warns 60 days
-- before expiry. The document itself (PDF, JPG or PNG) is private: only signed-in staff can open it.
CREATE TABLE certificates (
  id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  name            text        NOT NULL,
  kind            text        NOT NULL DEFAULT 'licence'
                              CHECK (kind IN ('licence', 'certificate', 'registration', 'report', 'other')),
  number          text        NOT NULL DEFAULT '',
  issuer          text        NOT NULL DEFAULT '',
  issued_on       date,
  expires_on      date,                                   -- empty: it does not expire
  products        jsonb       NOT NULL DEFAULT '[]',      -- product ids it covers; empty: the whole company
  notes           text        NOT NULL DEFAULT '',
  doc_name        text,
  doc_type        text        CHECK (doc_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  doc_data        bytea,
  doc_updated_at  timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX certificates_by_expiry ON certificates (expires_on);
