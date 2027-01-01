-- Project Two API schema (Cloudflare D1)
-- Only account identifiers, pair membership, and encrypted envelopes belong here.
-- Diary/chat/photo plaintext and the pair secret must never be stored in D1.

CREATE TABLE IF NOT EXISTS pairs (
  pair_id TEXT PRIMARY KEY,
  owner_uid TEXT NOT NULL,
  partner_uid TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending', 'active')),
  created_at INTEGER NOT NULL,
  activated_at INTEGER,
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

-- A Google account may participate in only one live private pairing at a time.
-- Expired, unconsumed pending invitations do not permanently reserve an account.
CREATE TRIGGER IF NOT EXISTS pairs_one_live_membership_on_insert
BEFORE INSERT ON pairs
WHEN EXISTS (
  SELECT 1
  FROM pairs existing
  LEFT JOIN invitations existing_invitation ON existing_invitation.pair_id = existing.pair_id
  WHERE (existing.owner_uid = NEW.owner_uid OR existing.partner_uid = NEW.owner_uid)
    AND (
      existing.status = 'active'
      OR (existing.status = 'pending'
        AND existing_invitation.consumed_at IS NULL
        AND existing_invitation.expires_at > CAST(strftime('%s', 'now') AS INTEGER) * 1000)
    )
)
BEGIN
  SELECT RAISE(ABORT, 'This Google account already has a private pairing');
END;

CREATE TRIGGER IF NOT EXISTS pairs_one_live_membership_on_activation
BEFORE UPDATE OF partner_uid, status ON pairs
WHEN NEW.status = 'active'
  AND NEW.partner_uid IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM pairs existing
    LEFT JOIN invitations existing_invitation ON existing_invitation.pair_id = existing.pair_id
    WHERE existing.pair_id <> NEW.pair_id
      AND (
        existing.owner_uid IN (NEW.owner_uid, NEW.partner_uid)
        OR existing.partner_uid IN (NEW.owner_uid, NEW.partner_uid)
      )
      AND (
        existing.status = 'active'
        OR (existing.status = 'pending'
          AND existing_invitation.consumed_at IS NULL
          AND existing_invitation.expires_at > CAST(strftime('%s', 'now') AS INTEGER) * 1000)
      )
  )
BEGIN
  SELECT RAISE(ABORT, 'One Google account can only belong to one private pairing');
END;
