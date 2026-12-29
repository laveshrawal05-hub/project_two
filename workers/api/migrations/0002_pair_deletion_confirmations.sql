-- Additive migration: authorization record for atomic two-party deletion.
-- Intentionally has no FK so the Worker can remove the FK-backed pair deletion
-- request and pair row in the same D1 transaction after recording consent.
CREATE TABLE IF NOT EXISTS pair_deletion_confirmations (
  pair_id TEXT PRIMARY KEY,
  requester_uid TEXT NOT NULL,
  confirmed_by_uid TEXT NOT NULL,
  confirmed_at INTEGER NOT NULL,
  CHECK (requester_uid <> confirmed_by_uid)
);
