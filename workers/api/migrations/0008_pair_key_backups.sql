-- Store each participant's own encrypted copy of the space key for account recovery.
-- The API stores only ciphertext. Recovery passphrases and decrypted keys stay in browsers.
CREATE TABLE IF NOT EXISTS pair_key_backups (
  pair_id TEXT NOT NULL REFERENCES pairs(pair_id),
  uid TEXT NOT NULL,
  backup_json TEXT NOT NULL CHECK (
    length(backup_json) BETWEEN 2 AND 4096 AND json_valid(backup_json)
  ),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (pair_id, uid)
);

CREATE INDEX IF NOT EXISTS idx_pair_key_backups_uid
  ON pair_key_backups(uid, updated_at DESC);
