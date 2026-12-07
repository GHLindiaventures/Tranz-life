-- Version 11: daily limits for the website chat assistant, kept in the database so they hold across every server
-- instance (on Vercel each instance has its own memory). One row per day and bucket:
--   'all'          every chat message that day (caps the Gemini bill)
--   'v:<hash>'     one visitor's messages that day; the hash is a one-way SHA-256 of their IP address, never the IP
-- Rows older than a week are removed by the chat service.
CREATE TABLE IF NOT EXISTS chat_usage (
  day     date    NOT NULL,
  bucket  text    NOT NULL,
  count   integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, bucket)
);
