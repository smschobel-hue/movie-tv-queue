BEGIN;

CREATE TABLE IF NOT EXISTS queue_comments (
  id BIGSERIAL PRIMARY KEY,
  queue_id BIGINT NOT NULL REFERENCES queue(id) ON DELETE CASCADE,
  author TEXT NOT NULL CHECK (length(btrim(author)) BETWEEN 1 AND 100),
  comment TEXT NOT NULL CHECK (length(btrim(comment)) BETWEEN 1 AND 500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS queue_comments_newest_first
  ON queue_comments (queue_id, created_at DESC, id DESC);

COMMIT;
