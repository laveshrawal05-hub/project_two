-- Bind a one-time invite to the intended, verified Google email.
-- Existing invitations remain valid for compatibility; new invites set this value.
ALTER TABLE invitations ADD COLUMN recipient_email TEXT;
CREATE INDEX IF NOT EXISTS idx_invitations_recipient_email
  ON invitations(recipient_email, expires_at);
