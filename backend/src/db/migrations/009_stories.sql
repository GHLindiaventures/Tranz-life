-- Version 9: stories (the website's blog, stories.html), managed on the admin panel's Stories page.
-- Every story lives here; the website has none of its own. body is the article in plain text (the format is described
-- in frontend/src/utils/story-text.js). The cover photo is an uploaded one (story_images) or, for the stories the
-- website started with, a photo in the website's public/assets folder (cover_url). Photos inside an article that were
-- uploaded on the admin panel are in story_photos. This creates the tables only: stories are added on the admin panel
-- (a new database starts with none).
CREATE TABLE IF NOT EXISTS stories (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug          text        NOT NULL UNIQUE,
  title         text        NOT NULL,
  category      text        NOT NULL,
  excerpt       text        NOT NULL DEFAULT '',
  body          text        NOT NULL DEFAULT '',
  minutes       integer     NOT NULL DEFAULT 4 CHECK (minutes BETWEEN 1 AND 120),
  published_on  date        NOT NULL DEFAULT current_date,
  status        text        NOT NULL DEFAULT 'published' CHECK (status IN ('published', 'hidden')),
  product_slug  text,
  cover_url     text        NOT NULL DEFAULT '',
  cover_alt     text        NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS story_images (
  story_id      bigint      PRIMARY KEY REFERENCES stories (id) ON DELETE CASCADE,
  content_type  text        NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  data          bytea       NOT NULL,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS story_photos (
  id            bigint      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  story_id      bigint      NOT NULL REFERENCES stories (id) ON DELETE CASCADE,
  content_type  text        NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  data          bytea       NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS story_photos_story ON story_photos (story_id);
