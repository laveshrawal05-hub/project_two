-- Adds a verifier for the client-derived proof of possession.
-- The proof itself is never stored; only SHA-256(proof) is stored in D1.
ALTER TABLE invitations ADD COLUMN invite_proof_hash TEXT;

CREATE TRIGGER invitations_require_proof_hash_insert
BEFORE INSERT ON invitations
WHEN NEW.invite_proof_hash IS NULL OR length(NEW.invite_proof_hash) != 64
BEGIN
  SELECT RAISE(ABORT, 'A 64-character invitation proof hash is required');
END;

CREATE TRIGGER invitations_proof_hash_immutable
BEFORE UPDATE OF invite_proof_hash ON invitations
WHEN NEW.invite_proof_hash != OLD.invite_proof_hash
BEGIN
  SELECT RAISE(ABORT, 'Invitation proof hash cannot be changed');
END;
