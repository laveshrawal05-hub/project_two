-- Enforce one private pairing per Google account.
-- A live pending invitation reserves only its owner; an expired pending invite does not.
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
