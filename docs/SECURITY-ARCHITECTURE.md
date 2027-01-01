# Project Two — security architecture

## Product promise

A private shared space for exactly two authenticated participants. Diary text, chat messages and private media must be encrypted on a participant's device before leaving that device. The service operator may manage accounts, infrastructure and ciphertext, but must not be able to decrypt private content.

## Current implementation

- Google sign-in remains Firebase Authentication.
- A Cloudflare Worker verifies Firebase ID-token signatures and checks issuer, audience, expiry and user subject against project `project-two-904b3`. It exposes authenticated endpoints for pairing, text records, and encrypted media.
- Cloudflare D1 database `project-two-core` stores pair membership metadata, one-time invitation records, rate-limit counters and encrypted record envelopes. The database was created in APAC.
- Invitations expire after 24 hours and are single-use. New invitations are not bound to a pre-entered email address: the sender shares the one-time link, and a different authenticated Google account can accept it. The Worker hashes the public invitation ID and verifies proof of possession derived from the separate fragment secret. The client sends only SHA-256(secret); D1 stores SHA-256(SHA-256(secret)). Older invitations that already contain a recipient-email hash retain that restriction. The Worker atomically activates a pair for one distinct second Firebase UID and applies per-user creation/redemption limits.
- The invitation URL contains a public random ID and a separate random 256-bit secret in the URL fragment. The public ID and a one-way proof derived from the fragment secret are sent to the Worker; the fragment secret itself is never sent. D1 stores a second hash of the proof. The pair secret is wrapped on the creator's device with HKDF-SHA-256 and AES-256-GCM using the fragment secret. Only the encrypted envelope is stored server-side.
- Pair secrets are imported as non-extractable HKDF CryptoKeys and persisted in browser IndexedDB. The raw pair secret is not persisted as a string.
- Shared diary/chat record helpers encrypt JSON client-side with AES-256-GCM, fresh salt/IV, and pair-scoped authenticated additional data. D1 records contain only the encrypted envelope, author UID and timestamp.
- Photos are resized/compressed to JPEG on the device, then encrypted as binary with AES-256-GCM before upload. D1 stores only the ciphertext envelope and operational metadata. The starter path caps compressed images at about 1 MB to stay below D1's 2 MB row/string limit; this is not a substitute for an object-storage service at larger scale.
- A recovery passphrase is optional. When supplied, the pair secret is exported in a separate JSON backup encrypted client-side with PBKDF2-SHA-256 (310,000 iterations) and AES-256-GCM. The backup file and passphrase must be kept separately. Without a recovery backup, losing the browser's local key can permanently remove access. The service cannot reconstruct the key.
- Users can delete their own diary/chat records and their own photos. Whole-space deletion requires one participant to request and the other to confirm; the second participant can decline, and the requester can cancel. A member-only export endpoint provides an encrypted snapshot of the most recent 200 text records and 15 photos; it contains ciphertext only and reports when older content was not included.
- Input validation rejects unknown payload fields, empty values and oversized fields.
- GitHub Actions runs Firestore/Storage baseline tests, cryptographic tests, invitation-key tests, Firebase ID-token verification tests, and frontend DOM/API smoke tests. Run #156 passed all four suites: Firestore/crypto/invitation/recovery, Storage rules, Worker auth, and frontend UI smoke.

## Important remaining work

- The feature-branch page UI uses the Worker API for pair invitations, shared diary records, private chat and encrypted photos. Diary/chat records refresh every 15 seconds while the page is visible and again when the tab becomes active; this is polling, not realtime push subscriptions. Photos refresh when the Photos tab is opened or manually revisited. The browser can restore the pair key from its encrypted recovery file.
- The latest Worker is deployed. Deployment ID: `418ec49316684a9cb25f1378ef01d3de`. Its live `/health` endpoint returned HTTP 200; unauthenticated `/v1/pairs` and invitation-revocation requests returned HTTP 401. The Worker CORS allowlist includes the isolated Pages preview origin.
- The isolated feature-branch frontend preview is live at `https://project-two-preview.pages.dev/` (noindex). Firebase Authentication still needs `project-two-preview.pages.dev` added to Authorized domains before Google sign-in can work on this preview. Cross-account live testing with two real Google accounts is still required, including invitation replay, expiry, same-account redemption, and unrelated-user access.
- A two-person deletion request/confirm/decline flow now exists for whole shared spaces. Complete paginated export and account-wide deletion remain unfinished. Pending unused invitations can now be revoked by their creator before creating a fresh private space. Browser/device adversarial testing is still a launch gate. Photo storage is intentionally capped for the free D1 starter architecture.
- The existing Firestore and Firebase Storage rules remain a tested baseline; the new pairing/content path uses the Cloudflare Worker and D1 service. Do not assume the Firebase rules are managing D1 access.
- Worker endpoint: `https://project-two-api.twoworlds.workers.dev`. The live health and unauthenticated-access checks are verified, but authenticated integration tests using two real Google accounts are still required before relying on the pair lifecycle.

## Threat model and boundaries

- Firebase ID tokens authenticate users; client-supplied UIDs are never trusted.
- Pair creation and membership changes are performed only by the Worker.
- A pair can become active only when a different authenticated UID redeems a valid, unexpired invitation.
- The Worker stores the hash of the invitation ID, not its raw value. The separate key-wrapping secret is held only in the invitation URL fragment and is not transmitted to the Worker.
- The Worker never decrypts pair keys or private records. It stores encrypted envelopes and operational metadata only.
- A user who receives the complete invitation link and signs in with a different Google account can join the pair. The link is a bearer secret, so share it only with the intended person.
- Browser-origin compromise, malicious extensions, device malware, or a compromised participant device can expose content while it is being read. Non-extractable IndexedDB keys reduce casual key extraction but do not make a compromised browser safe.
- Loss of both device keys and a recovery copy means the content cannot be decrypted. Recovery must not create an administrator backdoor.

## Launch gates

Do not describe the product as production-ready until the preview origin is authorized for Firebase sign-in, two-account pairing and replay/expiry attacks are exercised against the deployed service, all private content paths are verified in browsers, and recovery/deletion/export have been tested. The current code uses client-side authenticated encryption for text and photo payloads, but real-device verification is still a launch gate.
