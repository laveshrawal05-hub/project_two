-- Store keyed hashes of verified Google emails and random browser IDs only.
-- Do not store email addresses or raw browser IDs in D1.
ALTER TABLE pairs ADD COLUMN owner_email_hash TEXT;
ALTER TABLE pairs ADD COLUMN partner_email_hash TEXT;
ALTER TABLE pairs ADD COLUMN owner_device_hash TEXT;
ALTER TABLE pairs ADD COLUMN partner_device_hash TEXT;

CREATE INDEX IF NOT EXISTS idx_pairs_owner_email_hash
  ON pairs(owner_email_hash);
CREATE INDEX IF NOT EXISTS idx_pairs_partner_email_hash
  ON pairs(partner_email_hash);

CREATE TRIGGER IF NOT EXISTS pairs_one_live_email_on_insert
BEFORE INSERT ON pairs
WHEN NEW.owner_email_hash IS NOT NULL
  AND EXISTS (
    SELECT 1
    FROM pairs existing
    LEFT JOIN invitations existing_invitation ON existing_invitation.pair_id = existing.pair_id
    WHERE NEW.owner_email_hash IN (existing.owner_email_hash, existing.partner_email_hash)
      AND (
        existing.status = 'active'
        OR (existing.status = 'pending'
          AND existing_invitation.consumed_at IS NULL
          AND existing_invitation.expires_at > CAST(strftime('%s', 'now') AS INTEGER) * 1000)
      )
  )
BEGIN
  SELECT RAISE(ABORT, 'This verified Google email already belongs to a live private pairing');
END;

CREATE TRIGGER IF NOT EXISTS pairs_one_live_email_on_update
BEFORE UPDATE OF owner_email_hash, partner_email_hash, partner_uid, status ON pairs
WHEN (
    NEW.owner_email_hash IS NOT NULL
    AND NEW.partner_email_hash IS NOT NULL
    AND NEW.owner_email_hash = NEW.partner_email_hash
  )
  OR EXISTS (
    SELECT 1
    FROM pairs existing
    LEFT JOIN invitations existing_invitation ON existing_invitation.pair_id = existing.pair_id
    WHERE existing.pair_id <> NEW.pair_id
      AND (
        (NEW.owner_email_hash IS NOT NULL
          AND NEW.owner_email_hash IN (existing.owner_email_hash, existing.partner_email_hash))
        OR
        (NEW.partner_email_hash IS NOT NULL
          AND NEW.partner_email_hash IN (existing.owner_email_hash, existing.partner_email_hash))
      )
      AND (
        existing.status = 'active'
        OR (existing.status = 'pending'
          AND existing_invitation.consumed_at IS NULL
          AND existing_invitation.expires_at > CAST(strftime('%s', 'now') AS INTEGER) * 1000)
      )
  )
BEGIN
  SELECT RAISE(ABORT, 'One verified Google email can only belong to one live private pairing');
END;
