# Project Two — security architecture (reviewed foundation)

## Product promise
The product should feel simple: sign in, create a private pair, invite one person, and write memories. Security complexity stays behind the scenes. A pair has exactly two distinct participants. Diary text, chat messages, and private photos must be encrypted on the participant's device before upload. Firebase stores ciphertext and limited operational metadata; it must never receive the pair secret or plaintext private content.

## Implemented foundation
- Firebase Authentication uses Google sign-in.
- The browser crypto helper provides AES-256-GCM encryption for JSON records. It uses a random 256-bit pair secret, HKDF-SHA-256 key derivation, and a fresh salt/IV per record.
- Firestore rules restrict reads to active pair members and enforce a strict encrypted-entry envelope.
- Pair creation and invitation redemption are deliberately denied to clients until a trusted backend can validate and consume one-time invitations atomically.
- Storage rules restrict active-pair access and enforce size/content-type guardrails. These checks do not prove uploaded bytes are encrypted.
- Automated tests cover core Firestore and Storage access rules plus cryptographic round trips, wrong keys/context, and tampering. The new Storage Emulator suite is awaiting its first CI result.

## Not implemented yet
The website still stores diary entries in this browser's localStorage. It is not shared, cloud-synced, or end-to-end encrypted. The crypto helper is not connected to the diary form. Invitation UI, backend redemption, pair-secret transfer, encrypted photo handling, chat, and key recovery/export are not implemented. Do not store sensitive memories in this prototype.

## Simple invitation experience
1. Person A taps Create private space.
2. The backend creates a one-time invite with a short expiry and random secret.
3. Person A shares a QR code or private link.
4. Person B signs in and accepts. The backend validates and consumes the invite atomically, rejects expired/replayed invites, and binds one distinct second account.
5. The pair secret transfers end-to-end (prefer QR/local transfer) and is confirmed on both devices. It is never sent to Firebase.

The backend stores only a hash of the invite secret, enforces expiry/revocation and rate limits, and never logs the raw token. Ordinary users should never need Firebase Console or command-line steps.

## Key safety and recovery
The pair secret is generated locally and never stored in Firebase, analytics, logs, or telemetry. If it is lost without a secure recovery copy, old content cannot be decrypted. Recovery must be explicit and must not create an administrator backdoor. A simple encrypted export/recovery flow is required before launch.

## Data model
- pairs/{pairId}: owner UID, partner UID, status, creation timestamp; writable only by trusted backend.
- pairs/{pairId}/entries/{entryId}: version, salt, IV, ciphertext, author UID, server timestamp.
- pairs/{pairId}/media/{mediaId}: encrypted binary object in Storage; metadata must not contain private plaintext.

## Deployment and verification
- Firebase project ID: project-two-904b3. User confirmed Firestore database creation; exact region not independently verified.
- Rules are separate from GitHub Pages deployment. Deploy only after Emulator tests and review pass.
- Never commit service-account keys, API secrets, or pair secrets.
- GitHub Actions Emulator tests are a baseline, not an independent security audit. The Storage Emulator suite is newly added and must pass CI; the production invitation backend still needs its own adversarial tests.

## Four review lenses
1. Product simplicity: users see sign-in, create, invite, write, view.
2. Access control: only two distinct authenticated accounts can access an active pair; membership is server-managed and immutable from clients.
3. Cryptography: encrypt before cloud write; keys stay client-side; no plaintext fallback for shared data.
4. Operations and recovery: test expiry/replay, account loss, export/import, deletion, backups, and rate limits before launch.

## Launch gate
Do not describe the product as shared-private or end-to-end encrypted until invitation redemption, key transfer/recovery, encryption integration for every content path, Firestore and Storage tests, and two-account adversarial tests pass.
