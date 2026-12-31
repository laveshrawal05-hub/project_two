-- Bind a one-time invite to the intended, verified Google email.
-- Existing invitations remain valid for compatibility; new invites set this value.
ALTER TABLE invitations ADD COLUMN recipient_email_hash TEXT;
CREATE INDEX IF NOT EXISTS idx_invitations_recipient_email_hash
  ON invitations(recipient_email_hash, expires_at);
