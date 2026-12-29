# Project Two — Security architecture (foundation draft)

## Product security invariant

A pair has exactly two participants. Diary text, chat messages, and private photos
must be encrypted in the browser before leaving the participant's device. Firebase
may store ciphertext and operational metadata, but must not receive plaintext or
the pair secret. Firebase Authentication proves account identity; it does not
provide end-to-end encryption.

## Current foundation

- Firebase Authentication uses Google sign-in.
- Firestore rules define a pair as an owner plus one invited partner. A pending
  pair can be activated once by assigning the second participant and presenting
  its high-entropy bearer invite token; membership cannot subsequently be changed
  through client rules. The token must be shared privately and must not appear in
  public logs, analytics, or support messages.
- Pair entries accept only a versioned encryption envelope and author/timestamp
  metadata. Reads are restricted to active pair members.
- Storage rules allow only small `application/octet-stream` uploads under an
  active pair path. The client must encrypt photo bytes before upload.
- `src/crypto.js` provides AES-256-GCM authenticated encryption for JSON records.
  Each record gets a fresh random salt and IV; the pair ID is authenticated as
  additional data. The AES key is derived locally with PBKDF2-HMAC-SHA-256.

## Pair secret and recovery

The 256-bit pair secret is generated client-side. It must be transferred to the
second participant through a trusted channel (for example, a QR code shown only
to the two people while together). It must never be written to Firestore,
Storage, analytics, logs, or application telemetry.

Both participants need a safe way to retain the secret. If it is lost and no
encrypted recovery copy exists, old content cannot be decrypted. This is an
intentional consequence of server-blind encryption. A future recovery design
must be explicit and must not create an administrator backdoor. Do not silently
weaken this invariant for convenience.

## Important implementation work still required

This is a security foundation, not a launch-ready E2EE product. Before enabling
real shared memories, implement and test all of the following:

1. A complete invitation flow that generates a cryptographically random token,
   keeps it private, expires/revokes it, and prevents replay. The current rules
   treat the token as a bearer capability; production should add a trusted
   server-side redemption/expiry mechanism. Never rely on a pair ID alone.
2. A safe pair-secret transfer UX (prefer QR/local transfer), confirmation that
   both participants derived the same secret, and encrypted local persistence.
3. Client encryption/decryption integration for every diary, chat, and photo
   path. No plaintext fallback to local storage or cloud writes for shared data.
4. Encrypted export/import and a clear lost-device/key-recovery procedure.
5. Firestore and Storage Emulator tests for unauthorized users, pending pairs,
   third users, membership mutation, oversized uploads, and plaintext rejection.
6. Review rules for query behavior, rate limiting/abuse, account deletion,
   retention, backup deletion, and metadata minimization.
7. Independent security review before representing the service as end-to-end
   encrypted or inviting users to store sensitive content.

## Data model proposal

- `pairs/{pairId}`: owner UID, partner UID, status, creation timestamp.
- `pairs/{pairId}/entries/{entryId}`: version, salt, IV, ciphertext, author UID,
  server timestamp. The encrypted plaintext may contain title, body, and client
  creation time.
- `pairs/{pairId}/media/{mediaId}`: encrypted binary object in Storage; the
  corresponding metadata record contains only ciphertext-safe metadata.

## Deployment notes

The repository is a GitHub Pages static site. GitHub Pages does not execute
Firebase CLI deployment commands. Firebase rules must be deployed separately
from a trusted local environment or CI using a properly scoped Firebase service
account. Never commit service-account keys or other secrets.

The Firebase project ID is `project-two-904b3`. The Firestore database has not
yet been confirmed as created. The suggested region is `asia-south2` (Delhi),
but verify availability and choose the location before creating the default
database; Firestore database location cannot be changed afterward.

## Launch gate

Do not claim that Project Two is private, shared, or end-to-end encrypted until
the invitation flow, key handling, complete client encryption, rules tests,
and two-account adversarial tests have passed.
