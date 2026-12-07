-- Version 12: privacy-safe daily aggregate counters for the website chat assistant.
-- Stores only topic/efficiency counts and cumulative latency in ms (never raw messages, prompts, or PII).
CREATE TABLE IF NOT EXISTS chat_analytics (
  day       date    NOT NULL DEFAULT current_date,
  metric    text    NOT NULL,
  count     integer NOT NULL DEFAULT 0,
  total_ms  bigint  NOT NULL DEFAULT 0,
  PRIMARY KEY (day, metric)
);
