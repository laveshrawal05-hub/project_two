-- Allow a Google account to own or join multiple independent two-person spaces.
-- No pair, entry, media, invitation, or encryption-key data is changed here.
DROP TRIGGER IF EXISTS pairs_one_live_membership_on_insert;
DROP TRIGGER IF EXISTS pairs_one_live_membership_on_activation;
DROP TRIGGER IF EXISTS pairs_one_live_email_on_insert;
DROP TRIGGER IF EXISTS pairs_one_live_email_on_update;

-- Preserve the check that prevents the same verified Google identity from
-- occupying both seats in one space, while allowing it across distinct pair IDs.
CREATE TRIGGER IF NOT EXISTS pairs_distinct_email_per_space_on_update
BEFORE UPDATE OF owner_email_hash, partner_email_hash, partner_uid, status ON pairs
WHEN NEW.owner_email_hash IS NOT NULL
  AND NEW.partner_email_hash IS NOT NULL
  AND NEW.owner_email_hash = NEW.partner_email_hash
BEGIN
  SELECT RAISE(ABORT, 'The two participants in a private space must use different Google accounts');
END;
