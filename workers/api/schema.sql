-- Project Two API schema (Cloudflare D1)
-- Only account identifiers, pair membership, and encrypted envelopes belong here.
-- Diary/chat/photo plaintext and the pair secret must never be stored in D1.

CREATE TABLE IF NOT EXISTS pairs (
  pair_id TEXT PRIMARY KEY,
  owner_uid TEXT NOT NULL,
  partner_uid TEXT,
  owner_email_hash TEXT,
  partner_email_hash TEXT,
  owner_device_hash TEXT,
  partner_device_hash TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'active')),
  created_at INTEGER NOT NULL,
  activated_at INTEGER,
  record_revision INTEGER NOT NULL DEFAULT 0,
  CHECK (partner_uid IS NULL OR partner_uid <> owner_uid),
  CHECK (
    (status = 'pending' AND partner_uid IS NULL AND activated_at IS NULL) OR
    (status = 'active' AND partner_uid IS NOT NULL AND activated_at IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS invitations (
  token_hash TEXT PRIMARY KEY,
  pair_id TEXT NOT NULL UNIQUE REFERENCES pairs(pair_id),
  owner_uid TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  key_envelope TEXT NOT NULL,
  consumed_at INTEGER,
  consumed_by_uid TEXT,
  invite_proof_hash TEXT,
  recipient_email_hash TEXT,
  CHECK (
    (consumed_at IS NULL AND consumed_by_uid IS NULL) OR
    (consumed_at IS NOT NULL AND consumed_by_uid IS NOT NULL AND consumed_by_uid <> owner_uid)
  )
);

CREATE TABLE IF NOT EXISTS rate_limits (
  uid TEXT NOT NULL,
  action TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL CHECK (count > 0),
  PRIMARY KEY (uid, action)
);

CREATE TABLE IF NOT EXISTS entries (
  entry_id TEXT PRIMARY KEY,
  pair_id TEXT NOT NULL REFERENCES pairs(pair_id),
  author_uid TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version = 1),
  salt TEXT NOT NULL CHECK (length(salt) = 22),
  iv TEXT NOT NULL CHECK (length(iv) = 16),
  ciphertext TEXT NOT NULL CHECK (length(ciphertext) BETWEEN 22 AND 40000),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS media (
  media_id TEXT PRIMARY KEY,
  pair_id TEXT NOT NULL REFERENCES pairs(pair_id),
  author_uid TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version = 1),
  salt TEXT NOT NULL CHECK (length(salt) = 22),
  iv TEXT NOT NULL CHECK (length(iv) = 16),
  ciphertext TEXT NOT NULL CHECK (length(ciphertext) BETWEEN 22 AND 1400000),
  byte_length INTEGER NOT NULL CHECK (byte_length BETWEEN 1 AND 1050000),
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS pair_deletion_confirmations (
  pair_id TEXT PRIMARY KEY,
  requester_uid TEXT NOT NULL,
  confirmed_by_uid TEXT NOT NULL,
  confirmed_at INTEGER NOT NULL,
  CHECK (requester_uid <> confirmed_by_uid)
);

CREATE TABLE IF NOT EXISTS pair_deletions (
  pair_id TEXT PRIMARY KEY REFERENCES pairs(pair_id),
  requester_uid TEXT NOT NULL,
  requested_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_entries_pair_created
  ON entries(pair_id, created_at, entry_id);
CREATE INDEX IF NOT EXISTS idx_media_pair_created
  ON media(pair_id, created_at DESC, media_id);
CREATE INDEX IF NOT EXISTS idx_invitations_recipient_email_hash
  ON invitations(recipient_email_hash, expires_at);
CREATE INDEX IF NOT EXISTS idx_pairs_owner
  ON pairs(owner_uid, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pairs_partner
  ON pairs(partner_uid, created_at DESC);

-- Accounts may own or join multiple independent two-person spaces.
-- A single space still requires two distinct verified Google identities.
CREATE TRIGGER IF NOT EXISTS pairs_distinct_email_per_space_on_update
BEFORE UPDATE OF owner_email_hash, partner_email_hash, partner_uid, status ON pairs
WHEN NEW.owner_email_hash IS NOT NULL
  AND NEW.partner_email_hash IS NOT NULL
  AND NEW.owner_email_hash = NEW.partner_email_hash
BEGIN
  SELECT RAISE(ABORT, 'The two participants in a private space must use different Google accounts');
END;

CREATE INDEX IF NOT EXISTS idx_pairs_owner_email_hash
  ON pairs(owner_email_hash);
CREATE INDEX IF NOT EXISTS idx_pairs_partner_email_hash
  ON pairs(partner_email_hash);


-- Each participant may keep their own passphrase-encrypted copy of the space key.
-- The Worker stores ciphertext only; it never receives the recovery passphrase or plaintext key.
CREATE TABLE IF NOT EXISTS pair_key_backups (
  pair_id TEXT NOT NULL REFERENCES pairs(pair_id),
  uid TEXT NOT NULL,
  backup_json TEXT NOT NULL CHECK (length(backup_json) BETWEEN 2 AND 4096 AND json_valid(backup_json)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (pair_id, uid)
);

CREATE INDEX IF NOT EXISTS idx_pair_key_backups_uid
  ON pair_key_backups(uid, updated_at DESC);
