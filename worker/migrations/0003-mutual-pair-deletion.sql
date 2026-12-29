CREATE TABLE IF NOT EXISTS pair_deletions (
  pair_id TEXT PRIMARY KEY REFERENCES pairs(pair_id),
  requester_uid TEXT NOT NULL,
  requested_at INTEGER NOT NULL
);
