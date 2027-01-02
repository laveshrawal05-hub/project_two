const FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const ALLOWED_ORIGINS = new Set([
  "https://laveshrawal05-hub.github.io",
  "https://project-two-preview.pages.dev",
  "http://localhost:8000",
  "http://127.0.0.1:5500"
]);

// Cloudflare Pages immutable deployment hosts use an eight-character hex prefix.
// Restrict the preview pattern to deployments of this exact Pages project.
function isAllowedOrigin(origin) {
  return ALLOWED_ORIGINS.has(origin) ||
    /^https:\/\/[a-f0-9]{8}\.project-two-preview\.pages\.dev$/i.test(origin);
}
const encoder = new TextEncoder();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

function json(data, status = 200, origin = "") {
  const headers = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  if (origin && isAllowedOrigin(origin)) {
    headers.set("access-control-allow-origin", origin);
    headers.set("vary", "Origin");
    headers.set("access-control-allow-headers", "Authorization, Content-Type, X-TW-Device-ID");
    headers.set("access-control-allow-methods", "GET, POST, PUT, DELETE, OPTIONS");
    headers.set("access-control-max-age", "600");
  }
  return new Response(status === 204 ? null : JSON.stringify(data), { status, headers });
}

function decodeBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error("Invalid base64url");
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

function decodeJsonSegment(segment) {
  return JSON.parse(new TextDecoder().decode(decodeBase64Url(segment)));
}

let lastForcedJwksRefresh = 0;

async function loadJwks(fetcher, forceRefresh = false) {
  const cache = globalThis.caches?.default;
  const cacheKey = new Request(FIREBASE_JWKS_URL);
  if (cache && !forceRefresh) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached.json();
  }
  const response = await fetcher(FIREBASE_JWKS_URL, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error("Unable to retrieve Firebase signing keys");
  const jwks = await response.json();
  if (!Array.isArray(jwks.keys) || !jwks.keys.length) throw new Error("Firebase signing keys are unavailable");
  if (cache) {
    const cacheControl = response.headers.get("cache-control") || "";
    const match = /(?:^|,\s*)max-age=(\d+)/i.exec(cacheControl);
    const advertisedTtl = match ? Number(match[1]) : 3600;
    const ttl = Math.max(60, Math.min(Number.isFinite(advertisedTtl) ? advertisedTtl : 3600, 86400));
    const cachedResponse = new Response(JSON.stringify(jwks), {
      headers: { "content-type": "application/json", "cache-control": `public, max-age=${ttl}` }
    });
    await cache.put(cacheKey, cachedResponse);
  }
  return jwks;
}

// Verifies the Firebase ID token signature and the standard Firebase issuer,
// audience, subject and time claims. No client-supplied UID is trusted.
export async function verifyFirebaseIdToken(token, projectId, fetcher = globalThis.fetch) {
  if (typeof token !== "string" || token.length > 8192) throw new Error("Invalid bearer token");
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Malformed bearer token");
  const header = decodeJsonSegment(parts[0]);
  const claims = decodeJsonSegment(parts[1]);
  if (header.alg !== "RS256" || typeof header.kid !== "string") throw new Error("Unsupported token signature");
  let jwks = await loadJwks(fetcher);
  let jwk = jwks.keys.find(key => key.kid === header.kid && key.kty === "RSA" && key.use === "sig");
  if (!jwk && Date.now() - lastForcedJwksRefresh > 60_000) {
    // Refresh once after an unknown key to tolerate Google's signing-key rotation.
    lastForcedJwksRefresh = Date.now();
    jwks = await loadJwks(fetcher, true);
    jwk = jwks.keys.find(key => key.kid === header.kid && key.kty === "RSA" && key.use === "sig");
  }
  if (!jwk) throw new Error("Unknown Firebase signing key");
  const publicKey = await crypto.subtle.importKey(
    "jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    decodeBase64Url(parts[2]),
    encoder.encode(parts[0] + "." + parts[1])
  );
  if (!valid) throw new Error("Invalid bearer token signature");

  const now = Math.floor(Date.now() / 1000);
  const issuer = "https://securetoken.google.com/" + projectId;
  if (claims.aud !== projectId || claims.iss !== issuer ||
      typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 128 ||
      !Number.isFinite(claims.exp) || claims.exp <= now ||
      !Number.isFinite(claims.iat) || claims.iat > now + 300 ||
      !Number.isFinite(claims.auth_time) || claims.auth_time > now + 300) {
    throw new Error("Invalid Firebase token claims");
  }
  return {
    uid: claims.sub,
    email: typeof claims.email === "string" ? claims.email.trim().toLowerCase() : null,
    emailVerified: claims.email_verified === true,
    signInProvider: typeof claims.firebase?.sign_in_provider === "string"
      ? claims.firebase.sign_in_provider : null
  };
}

function validateKeyEnvelope(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value).sort().join(",");
  return keys === "ciphertext,iv,salt,version" &&
    value.version === 1 &&
    typeof value.salt === "string" && /^[A-Za-z0-9_-]{22}$/.test(value.salt) &&
    typeof value.iv === "string" && /^[A-Za-z0-9_-]{16}$/.test(value.iv) &&
    typeof value.ciphertext === "string" && /^[A-Za-z0-9_-]{40,256}$/.test(value.ciphertext);
}

function validateRecordEnvelope(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value).sort().join(",");
  return keys === "ciphertext,iv,salt,version" &&
    value.version === 1 &&
    typeof value.salt === "string" && /^[A-Za-z0-9_-]{22}$/.test(value.salt) &&
    typeof value.iv === "string" && /^[A-Za-z0-9_-]{16}$/.test(value.iv) &&
    typeof value.ciphertext === "string" && /^[A-Za-z0-9_-]{22,40000}$/.test(value.ciphertext);
}

// A backup is encrypted by the client using a passphrase. Validate the strict
// shape before storing it so this endpoint cannot become a generic file store.
export function validateKeyBackupEnvelope(value, expectedPairId = null) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value).sort().join(",");
  return keys === "ciphertext,format,iterations,iv,kdf,pairId,salt,version" &&
    value.format === "project-two-key-backup" &&
    value.version === 1 &&
    value.kdf === "PBKDF2-SHA-256" &&
    value.iterations === 310_000 &&
    UUID_RE.test(value.pairId || "") &&
    (!expectedPairId || value.pairId === expectedPairId) &&
    typeof value.salt === "string" && /^[A-Za-z0-9_-]{22}$/.test(value.salt) &&
    typeof value.iv === "string" && /^[A-Za-z0-9_-]{16}$/.test(value.iv) &&
    typeof value.ciphertext === "string" && /^[A-Za-z0-9_-]{64}$/.test(value.ciphertext);
}

async function sha256Hex(value) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
  return Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function hmacSha256Hex(secret, value) {
  if (typeof secret !== "string" || secret.length < 32) {
    throw Object.assign(new Error("Account identity protection is not configured."), { status: 503 });
  }
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
  return Array.from(signature, byte => byte.toString(16).padStart(2, "0")).join("");
}

async function getIdentityHashes(request, env, identity) {
  if (identity.signInProvider !== "google.com" || identity.emailVerified !== true ||
      typeof identity.email !== "string" || !identity.email.trim()) {
    throw Object.assign(new Error("Sign in with a verified Google account."), { status: 403 });
  }
  const normalizedEmail = identity.email.trim().toLowerCase();
  const emailHash = await hmacSha256Hex(
    env.IDENTITY_HASH_SECRET,
    "project-two:email:v1:" + normalizedEmail
  );
  const rawDeviceId = request.headers.get("x-tw-device-id") || "";
  const deviceHash = UUID_RE.test(rawDeviceId)
    ? await hmacSha256Hex(
      env.IDENTITY_HASH_SECRET,
      "project-two:browser:v1:" + rawDeviceId.toLowerCase()
    )
    : null;
  return { emailHash, deviceHash };
}

async function readJson(request, maxBytes = 16_384) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > maxBytes) throw Object.assign(new Error("Request body is too large"), { status: 413 });
  const text = await request.text();
  if (encoder.encode(text).length > maxBytes) throw Object.assign(new Error("Request body is too large"), { status: 413 });
  try { return JSON.parse(text); }
  catch { throw Object.assign(new Error("Invalid JSON body"), { status: 400 }); }
}

async function authenticate(request, env) {
  const value = request.headers.get("authorization") || "";
  const match = /^Bearer (.+)$/.exec(value);
  if (!match) throw Object.assign(new Error("Sign-in is required"), { status: 401 });
  try {
    return await verifyFirebaseIdToken(match[1], env.FIREBASE_PROJECT_ID);
  } catch {
    throw Object.assign(new Error("Your sign-in session is invalid or expired"), { status: 401 });
  }
}

function rateLimitStatement(uid, action, windowStart) {
  return {
    sql: `INSERT INTO rate_limits (uid, action, window_start, count)
      VALUES (?, ?, ?, 1)
      ON CONFLICT(uid, action) DO UPDATE SET
        count = CASE WHEN rate_limits.window_start = excluded.window_start THEN rate_limits.count + 1 ELSE 1 END,
        window_start = excluded.window_start
      RETURNING count`,
    params: [uid, action, windowStart]
  };
}

function requireDb(env) {
  if (!env.DB || !env.FIREBASE_PROJECT_ID) throw new Error("Service configuration is incomplete");
}

async function createInvitation(request, env, identity) {
  const { uid, emailVerified, signInProvider } = identity;
  const body = await readJson(request);
  const pairId = body?.pairId;
  const inviteId = body?.inviteId;
  const inviteProofHash = body?.inviteProofHash;
  const keyEnvelope = body?.keyEnvelope;
  if (signInProvider !== "google.com" || !emailVerified || !identity.email ||
      !UUID_RE.test(pairId || "") || !TOKEN_RE.test(inviteId || "") ||
      typeof inviteProofHash !== "string" || !/^[a-f0-9]{64}$/.test(inviteProofHash) ||
      !validateKeyEnvelope(keyEnvelope) ||
      Object.keys(body).sort().join(",") !== "inviteId,inviteProofHash,keyEnvelope,pairId") {
    return json({ error: "Use a verified Google account to create this invitation." }, 400, request.headers.get("origin") || "");
  }

  const { emailHash, deviceHash } = await getIdentityHashes(request, env, identity);
  const now = Date.now();
  const windowStart = Math.floor(now / 3_600_000) * 3_600_000;
  const expiresAt = now + 24 * 60 * 60 * 1000;
  const tokenHash = await sha256Hex(inviteId);
  const rate = rateLimitStatement(uid, "invite_create", windowStart);
  const results = await env.DB.batch([
    env.DB.prepare(rate.sql).bind(...rate.params),
    env.DB.prepare(`INSERT INTO pairs
      (pair_id, owner_uid, partner_uid, owner_email_hash, owner_device_hash, status, created_at, activated_at)
      SELECT ?, ?, NULL, ?, ?, 'pending', ?, NULL
      WHERE (SELECT count FROM rate_limits WHERE uid = ? AND action = 'invite_create') <= 5`)
      .bind(pairId, uid, emailHash, deviceHash, now, uid),
    env.DB.prepare(`INSERT INTO invitations (token_hash, pair_id, owner_uid, expires_at, created_at, key_envelope, invite_proof_hash)
      SELECT ?, ?, ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM pairs WHERE pair_id = ? AND owner_uid = ? AND status = 'pending')`)
      .bind(tokenHash, pairId, uid, expiresAt, now, JSON.stringify(keyEnvelope), inviteProofHash, pairId, uid)
  ]);
  if ((results[1]?.meta?.changes || 0) !== 1) {
    const count = results[0]?.results?.[0]?.count || 0;
    if (count > 5) {
      return json({ error: "Invitation limit reached. Try again later." }, 429, request.headers.get("origin") || "");
    }
    return json({ error: "The invitation could not be created. Please try again." },
      409, request.headers.get("origin") || "");
  }
  if ((results[2]?.meta?.changes || 0) !== 1) throw new Error("Invitation could not be stored");
  return json({ pairId, expiresAt }, 201, request.headers.get("origin") || "");
}

async function checkInvitation(request, env, identity) {
  const { uid, email, emailVerified } = identity;
  const body = await readJson(request, 4096);
  const inviteId = body?.inviteId;
  const inviteProof = body?.inviteProof;
  if (!TOKEN_RE.test(inviteId || "") ||
      typeof inviteProof !== "string" || !/^[a-f0-9]{64}$/.test(inviteProof) ||
      Object.keys(body || {}).sort().join(",") !== "inviteId,inviteProof") {
    return json({ error: "Invalid invitation check" }, 400, request.headers.get("origin") || "");
  }

  let identityHashes;
  try { identityHashes = await getIdentityHashes(request, env, identity); }
  catch (error) { return json({ error: error.message }, error.status || 403, request.headers.get("origin") || ""); }
  const { emailHash } = identityHashes;

  const tokenHash = await sha256Hex(inviteId);
  const inviteProofHash = await sha256Hex(inviteProof);
  const invitation = await env.DB.prepare(`
    SELECT pairs.pair_id, pairs.owner_uid, pairs.partner_uid, pairs.owner_email_hash, pairs.status,
           invitations.consumed_at, invitations.expires_at, invitations.key_envelope,
           invitations.recipient_email_hash
    FROM invitations
    INNER JOIN pairs ON pairs.pair_id = invitations.pair_id
    WHERE invitations.token_hash = ? AND invitations.invite_proof_hash = ?
    LIMIT 1
  `).bind(tokenHash, inviteProofHash).first();

  if (!invitation) {
    return json({ valid: false, reason: "unavailable" }, 200, request.headers.get("origin") || "");
  }

  if (invitation.status === "active" &&
      (invitation.owner_uid === uid || invitation.partner_uid === uid)) {
    return json({ valid: false, alreadyMember: true }, 200, request.headers.get("origin") || "");
  }

  if (invitation.status !== "pending" ||
      invitation.partner_uid !== null ||
      invitation.consumed_at !== null ||
      Number(invitation.expires_at) <= Date.now()) {
    return json({ valid: false, reason: "unavailable" }, 200, request.headers.get("origin") || "");
  }

  if (invitation.owner_uid === uid) {
    return json({ valid: false, reason: "same_account" }, 200, request.headers.get("origin") || "");
  }
  if (invitation.owner_email_hash && invitation.owner_email_hash === emailHash) {
    return json({ valid: false, reason: "same_email" }, 200, request.headers.get("origin") || "");
  }

  const invitedEmailHash = email ? await sha256Hex(inviteId + ":" + email.trim().toLowerCase()) : null;
  if (invitation.recipient_email_hash &&
      (identity.signInProvider !== "google.com" || !emailVerified ||
        invitedEmailHash !== invitation.recipient_email_hash)) {
    return json({ valid: false, reason: "wrong_recipient" }, 200, request.headers.get("origin") || "");
  }

  let keyEnvelope;
  try { keyEnvelope = JSON.parse(invitation.key_envelope); }
  catch { throw new Error("Stored invitation is malformed"); }
  if (!validateKeyEnvelope(keyEnvelope)) throw new Error("Stored invitation key is invalid");
  return json({
    valid: true,
    pairId: invitation.pair_id,
    keyEnvelope
  }, 200, request.headers.get("origin") || "");
}

async function redeemInvitation(request, env, identity) {
  const { uid, email, emailVerified } = identity;
  const recipientEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (identity.signInProvider !== "google.com" || !emailVerified || !recipientEmail) {
    return json({ error: "Sign in with the invited Google account." }, 403, request.headers.get("origin") || "");
  }
  const body = await readJson(request, 4096);
  const inviteId = body?.inviteId;
  const inviteProof = body?.inviteProof;
  if (!TOKEN_RE.test(inviteId || "") ||
      typeof inviteProof !== "string" || !/^[a-f0-9]{64}$/.test(inviteProof) ||
      Object.keys(body || {}).sort().join(",") !== "inviteId,inviteProof") {
    return json({ error: "Invalid invitation" }, 400, request.headers.get("origin") || "");
  }
  const { emailHash, deviceHash } = await getIdentityHashes(request, env, identity);
  const now = Date.now();
  const windowStart = Math.floor(now / 3_600_000) * 3_600_000;
  const tokenHash = await sha256Hex(inviteId);
  const inviteProofHash = await sha256Hex(inviteProof);
  const recipientEmailHash = await sha256Hex(inviteId + ":" + recipientEmail);
  const rate = rateLimitStatement(uid, "invite_redeem", windowStart);
  const results = await env.DB.batch([
    env.DB.prepare(rate.sql).bind(...rate.params),
    env.DB.prepare(`UPDATE pairs
      SET partner_uid = ?, partner_email_hash = ?, partner_device_hash = ?, status = 'active', activated_at = ?
      WHERE pair_id = (
        SELECT pair_id FROM invitations
        WHERE token_hash = ? AND invite_proof_hash = ? AND consumed_at IS NULL AND expires_at > ? AND owner_uid <> ?
          AND (recipient_email_hash IS NULL OR recipient_email_hash = ?)
          AND (owner_email_hash IS NULL OR owner_email_hash <> ?)
      )
      AND owner_uid <> ? AND status = 'pending' AND partner_uid IS NULL
      AND (SELECT count FROM rate_limits WHERE uid = ? AND action = 'invite_redeem') <= 20`)
      .bind(uid, emailHash, deviceHash, now, tokenHash, inviteProofHash, now, uid,
        recipientEmailHash, emailHash, uid, uid),
    env.DB.prepare(`UPDATE invitations
      SET consumed_at = ?, consumed_by_uid = ?
      WHERE token_hash = ? AND invite_proof_hash = ? AND consumed_at IS NULL AND expires_at > ?
      AND EXISTS (
        SELECT 1 FROM pairs
        WHERE pairs.pair_id = invitations.pair_id AND pairs.status = 'active' AND pairs.partner_uid = ?
      )
      RETURNING pair_id, owner_uid, key_envelope, expires_at`)
      .bind(now, uid, tokenHash, inviteProofHash, now, uid)
  ]);
  const rows = results[2]?.results || [];
  if (!rows.length) {
    const count = results[0]?.results?.[0]?.count || 0;
    if (count > 20) {
      return json({ error: "Invitation attempts are temporarily limited." }, 429, request.headers.get("origin") || "");
    }
    return json({ error: "Invitation is invalid, expired, already used, or belongs to this account." },
      400, request.headers.get("origin") || "");
  }
  let keyEnvelope;
  try { keyEnvelope = JSON.parse(rows[0].key_envelope); }
  catch { throw new Error("Stored invitation is malformed"); }
  return json({
    pairId: rows[0].pair_id,
    ownerUid: rows[0].owner_uid,
    keyEnvelope,
    expiresAt: rows[0].expires_at
  }, 200, request.headers.get("origin") || "");
}

async function listPairs(request, env, identity) {
  const { uid } = identity;
  const { emailHash, deviceHash } = await getIdentityHashes(request, env, identity);
  if (deviceHash) {
    await env.DB.prepare(`UPDATE pairs SET
      owner_email_hash = CASE WHEN owner_uid = ? AND owner_email_hash IS NULL THEN ? ELSE owner_email_hash END,
      partner_email_hash = CASE WHEN partner_uid = ? AND partner_email_hash IS NULL THEN ? ELSE partner_email_hash END,
      owner_device_hash = CASE WHEN owner_uid = ? AND owner_device_hash IS NULL THEN ? ELSE owner_device_hash END,
      partner_device_hash = CASE WHEN partner_uid = ? AND partner_device_hash IS NULL THEN ? ELSE partner_device_hash END
      WHERE (owner_uid = ? OR partner_uid = ?)
        AND (status = 'active' OR (status = 'pending' AND EXISTS (
          SELECT 1 FROM invitations
          WHERE invitations.pair_id = pairs.pair_id AND invitations.consumed_at IS NULL
            AND invitations.expires_at > ?
        )))`)
      .bind(uid, emailHash, uid, emailHash, uid, deviceHash, uid, deviceHash, uid, uid, Date.now()).run();
  } else {
    await env.DB.prepare(`UPDATE pairs SET
      owner_email_hash = CASE WHEN owner_uid = ? AND owner_email_hash IS NULL THEN ? ELSE owner_email_hash END,
      partner_email_hash = CASE WHEN partner_uid = ? AND partner_email_hash IS NULL THEN ? ELSE partner_email_hash END
      WHERE (owner_uid = ? OR partner_uid = ?)
        AND (status = 'active' OR (status = 'pending' AND EXISTS (
          SELECT 1 FROM invitations
          WHERE invitations.pair_id = pairs.pair_id AND invitations.consumed_at IS NULL
            AND invitations.expires_at > ?
        )))`)
      .bind(uid, emailHash, uid, emailHash, uid, uid, Date.now()).run();
  }
  const result = await env.DB.prepare(`SELECT pairs.pair_id, pairs.owner_uid, pairs.partner_uid,
      pairs.status, pairs.created_at, pairs.activated_at,
      CASE WHEN pairs.owner_device_hash IS NOT NULL
        AND pairs.partner_device_hash IS NOT NULL
        AND pairs.owner_device_hash = pairs.partner_device_hash THEN 1 ELSE 0 END AS same_browser
    FROM pairs
    LEFT JOIN invitations ON invitations.pair_id = pairs.pair_id
    WHERE (pairs.owner_uid = ? OR pairs.partner_uid = ?)
      AND (
        pairs.status = 'active'
        OR (pairs.status = 'pending'
          AND invitations.consumed_at IS NULL
          AND invitations.expires_at > ?)
      )
    ORDER BY pairs.created_at DESC LIMIT 100`)
    .bind(uid, uid, Date.now()).all();
  return json({ pairs: result.results || [] }, 200, request.headers.get("origin") || "");
}

async function pairMembership(env, pairId, uid) {
  return env.DB.prepare(`SELECT pair_id FROM pairs WHERE pair_id = ? AND status = 'active'
    AND (owner_uid = ? OR partner_uid = ?) LIMIT 1`).bind(pairId, uid, uid).first();
}

// A member may store/retrieve only their own encrypted recovery backup. The
// owner may prepare it while an invitation is pending; partners can do so only
// after accepting. The database never receives the passphrase or plaintext key.
async function pairKeyBackup(request, env, uid, pairId) {
  const origin = request.headers.get("origin") || "";
  if (!UUID_RE.test(pairId)) return json({ error: "Invalid private space ID." }, 400, origin);
  const pair = await env.DB.prepare(`SELECT pair_id, owner_uid, partner_uid, status
    FROM pairs WHERE pair_id = ? AND (owner_uid = ? OR partner_uid = ?) LIMIT 1`)
    .bind(pairId, uid, uid).first();
  if (!pair || (pair.status !== "active" && pair.owner_uid !== uid)) {
    return json({ error: "Private space not found." }, 404, origin);
  }

  if (request.method === "GET") {
    const saved = await env.DB.prepare(`SELECT backup_json, updated_at
      FROM pair_key_backups WHERE pair_id = ? AND uid = ? LIMIT 1`)
      .bind(pairId, uid).first();
    if (!saved) return json({ backup: null }, 200, origin);
    let backup;
    try { backup = JSON.parse(saved.backup_json); }
    catch { throw new Error("Stored encrypted recovery backup is damaged."); }
    if (!validateKeyBackupEnvelope(backup, pairId)) {
      throw new Error("Stored encrypted recovery backup is invalid.");
    }
    return json({ backup, updatedAt: saved.updated_at }, 200, origin);
  }

  if (request.method === "PUT") {
    const backup = await readJson(request, 4096);
    if (!validateKeyBackupEnvelope(backup, pairId) || JSON.stringify(backup).length > 4096) {
      return json({ error: "This is not a valid encrypted key backup for this private space." }, 400, origin);
    }
    const now = Date.now();
    await env.DB.prepare(`INSERT INTO pair_key_backups (pair_id, uid, backup_json, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(pair_id, uid) DO UPDATE SET
        backup_json = excluded.backup_json,
        updated_at = excluded.updated_at`)
      .bind(pairId, uid, JSON.stringify(backup), now).run();
    return json({ saved: true, updatedAt: now }, 200, origin);
  }

  return json({ error: "Method not allowed." }, 405, origin);
}

async function revokePendingInvitation(request, env, uid, pairId) {
  const origin = request.headers.get("origin") || "";
  if (!UUID_RE.test(pairId)) return json({ error: "Invalid pair ID" }, 400, origin);
  const pending = await env.DB.prepare(`SELECT pair_id FROM pairs
    WHERE pair_id = ? AND owner_uid = ? AND status = 'pending' AND partner_uid IS NULL LIMIT 1`)
    .bind(pairId, uid).first();
  if (!pending) return json({ error: "Pending invitation not found or already accepted." }, 404, origin);

  const results = await env.DB.batch([
    env.DB.prepare(`DELETE FROM invitations
      WHERE pair_id = ? AND owner_uid = ? AND consumed_at IS NULL`).bind(pairId, uid),
    env.DB.prepare("DELETE FROM pair_key_backups WHERE pair_id = ?").bind(pairId),
    env.DB.prepare(`DELETE FROM pairs
      WHERE pair_id = ? AND owner_uid = ? AND status = 'pending' AND partner_uid IS NULL
      AND NOT EXISTS (SELECT 1 FROM invitations WHERE pair_id = ? AND consumed_at IS NOT NULL)`)
      .bind(pairId, uid, pairId)
  ]);
  if ((results[2]?.meta?.changes || 0) !== 1) {
    return json({ error: "The invitation was accepted before it could be cancelled." }, 409, origin);
  }
  return json({ revoked: true }, 200, origin);
}


export function validateMediaEnvelope(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value).sort().join(",");
  return keys === "ciphertext,iv,salt,version" &&
    value.version === 1 &&
    typeof value.salt === "string" && /^[A-Za-z0-9_-]{22}$/.test(value.salt) &&
    typeof value.iv === "string" && /^[A-Za-z0-9_-]{16}$/.test(value.iv) &&
    typeof value.ciphertext === "string" && /^[A-Za-z0-9_-]{22,1400000}$/.test(value.ciphertext);
}

async function pairMedia(request, env, uid, pairId, mediaId = null) {
  if (!UUID_RE.test(pairId)) return json({ error: "Invalid pair ID" }, 400, request.headers.get("origin") || "");
  const member = await pairMembership(env, pairId, uid);
  if (!member) return json({ error: "Private space not found" }, 404, request.headers.get("origin") || "");

  if (!mediaId && request.method === "GET") {
    const search = new URL(request.url).searchParams;
    if (search.get("summary") === "1") {
      const summary = await env.DB.prepare(
        "SELECT COUNT(*) AS count, COALESCE(MAX(created_at), 0) AS latest FROM media WHERE pair_id = ?"
      ).bind(pairId).first();
      return json({
        revision: String(Number(summary?.count || 0)) + ":" + String(Number(summary?.latest || 0))
      }, 200, request.headers.get("origin") || "");
    }
    const cursorValue = search.get("before");
    let sql = `SELECT media_id, author_uid, created_at, byte_length
      FROM media WHERE pair_id = ?`;
    const bindings = [pairId];
    if (cursorValue) {
      const cursor = /^(\d{1,16}):([0-9a-f-]{36})$/i.exec(cursorValue);
      if (!cursor) return json({ error: "Invalid photo cursor" }, 400, request.headers.get("origin") || "");
      sql += " AND (created_at < ? OR (created_at = ? AND media_id < ?))";
      bindings.push(Number(cursor[1]), Number(cursor[1]), cursor[2]);
    }
    sql += " ORDER BY created_at DESC, media_id DESC LIMIT 41";
    const result = await env.DB.prepare(sql).bind(...bindings).all();
    const descending = result.results || [];
    const hasMore = descending.length > 40;
    const photos = descending.slice(0, 40);
    const last = photos[photos.length - 1];
    const nextCursor = hasMore && last ? String(last.created_at) + ":" + last.media_id : null;
    return json({ photos, nextCursor }, 200, request.headers.get("origin") || "");
  }

  if (!mediaId && request.method === "POST") {
    const body = await readJson(request, 1_500_000);
    if (!validateMediaEnvelope(body)) {
      return json({ error: "Invalid or oversized encrypted photo. Choose a smaller image." }, 400, request.headers.get("origin") || "");
    }
    const mediaIdNew = crypto.randomUUID();
    const createdAt = Date.now();
    const byteLength = Math.floor(body.ciphertext.length * 3 / 4);
    const windowStart = Math.floor(createdAt / 3_600_000) * 3_600_000;
    const rate = rateLimitStatement(uid, "media_upload", windowStart);
    const results = await env.DB.batch([
      env.DB.prepare(rate.sql).bind(...rate.params),
      env.DB.prepare(`INSERT INTO media (media_id, pair_id, author_uid, version, salt, iv, ciphertext, byte_length, created_at)
        SELECT ?, ?, ?, 1, ?, ?, ?, ?, ?
        WHERE (SELECT count FROM rate_limits WHERE uid = ? AND action = 'media_upload') <= 40`)
        .bind(mediaIdNew, pairId, uid, body.salt, body.iv, body.ciphertext, byteLength, createdAt, uid)
    ]);
    if ((results[1]?.meta?.changes || 0) !== 1) {
      const count = Number(results[0]?.results?.[0]?.count || 0);
      if (count > 40) return json({ error: "Photo upload limit reached. Try again later." }, 429, request.headers.get("origin") || "");
      throw new Error("The encrypted photo could not be saved.");
    }
    return json({ mediaId: mediaIdNew, authorUid: uid, byteLength, createdAt }, 201, request.headers.get("origin") || "");
  }

  if (!mediaId || !UUID_RE.test(mediaId)) {
    return json({ error: "Invalid photo ID" }, 400, request.headers.get("origin") || "");
  }

  if (request.method === "GET") {
    const item = await env.DB.prepare(`SELECT media_id, version, salt, iv, ciphertext, byte_length, created_at
      FROM media WHERE pair_id = ? AND media_id = ? LIMIT 1`).bind(pairId, mediaId).first();
    if (!item) return json({ error: "Photo not found" }, 404, request.headers.get("origin") || "");
    return json({ photo: item }, 200, request.headers.get("origin") || "");
  }

  if (request.method === "DELETE") {
    const deleted = await env.DB.prepare(`DELETE FROM media
      WHERE pair_id = ? AND media_id = ? AND author_uid = ?`).bind(pairId, mediaId, uid).run();
    if ((deleted.meta?.changes || 0) !== 1) {
      return json({ error: "Photo not found or only its uploader can delete it" }, 404, request.headers.get("origin") || "");
    }
    return json({ deleted: true }, 200, request.headers.get("origin") || "");
  }

  return json({ error: "Method not allowed" }, 405, request.headers.get("origin") || "");
}


async function exportPair(request, env, uid, pairId) {
  if (!UUID_RE.test(pairId)) return json({ error: "Invalid pair ID" }, 400, request.headers.get("origin") || "");
  const member = await pairMembership(env, pairId, uid);
  if (!member) return json({ error: "Private space not found" }, 404, request.headers.get("origin") || "");

  const [entryResult, mediaResult] = await Promise.all([
    env.DB.prepare(`SELECT entry_id, author_uid, version, salt, iv, ciphertext, created_at
      FROM entries WHERE pair_id = ? ORDER BY created_at DESC, entry_id DESC LIMIT 201`).bind(pairId).all(),
    env.DB.prepare(`SELECT media_id, author_uid, version, salt, iv, ciphertext, byte_length, created_at
      FROM media WHERE pair_id = ? ORDER BY created_at DESC, media_id DESC LIMIT 16`).bind(pairId).all()
  ]);
  const entries = entryResult.results || [];
  const photos = mediaResult.results || [];
  return json({
    format: "project-two-encrypted-export",
    version: 1,
    pairId,
    exportedAt: Date.now(),
    entries: entries.slice(0, 200),
    photos: photos.slice(0, 15),
    truncated: {
      entries: entries.length > 200,
      photos: photos.length > 15
    }
  }, 200, request.headers.get("origin") || "");
}

async function pairEntries(request, env, uid, pairId, entryId = null) {
  const origin = request.headers.get("origin") || "";
  if (!UUID_RE.test(pairId)) return json({ error: "Invalid pair ID" }, 400, origin);
  const member = await pairMembership(env, pairId, uid);
  if (!member) return json({ error: "Private space not found" }, 404, origin);

  if (entryId) {
    if (!UUID_RE.test(entryId)) return json({ error: "Invalid record ID" }, 400, origin);
    if (request.method === "DELETE") {
      const results = await env.DB.batch([
        env.DB.prepare(`UPDATE pairs SET record_revision = record_revision + 1
          WHERE pair_id = ? AND EXISTS (
            SELECT 1 FROM entries WHERE pair_id = ? AND entry_id = ? AND author_uid = ?
          )`).bind(pairId, pairId, entryId, uid),
        env.DB.prepare(`DELETE FROM entries
          WHERE pair_id = ? AND entry_id = ? AND author_uid = ?`).bind(pairId, entryId, uid)
      ]);
      if ((results[1]?.meta?.changes || 0) !== 1) {
        return json({ error: "Record not found or only its author can delete it" }, 404, origin);
      }
      return json({ deleted: true }, 200, origin);
    }
    if (request.method === "PUT") {
      const body = await readJson(request, 48_000);
      if (!validateRecordEnvelope(body) || Object.keys(body).sort().join(",") !== "ciphertext,iv,salt,version") {
        return json({ error: "Invalid encrypted record" }, 400, origin);
      }
      const results = await env.DB.batch([
        env.DB.prepare(`UPDATE entries
          SET version = 1, salt = ?, iv = ?, ciphertext = ?
          WHERE pair_id = ? AND entry_id = ? AND author_uid = ?`)
          .bind(body.salt, body.iv, body.ciphertext, pairId, entryId, uid),
        env.DB.prepare(`UPDATE pairs SET record_revision = record_revision + 1
          WHERE pair_id = ? AND EXISTS (
            SELECT 1 FROM entries WHERE pair_id = ? AND entry_id = ? AND author_uid = ?
          )`).bind(pairId, pairId, entryId, uid)
      ]);
      if ((results[0]?.meta?.changes || 0) !== 1) {
        return json({ error: "Record not found or only its author can edit it" }, 404, origin);
      }
      return json({ updated: true }, 200, origin);
    }
    return json({ error: "Method not allowed" }, 405, origin);
  }

  if (request.method === "GET") {
    const search = new URL(request.url).searchParams;
    if (search.get("summary") === "1") {
      const result = await env.DB.prepare(`SELECT record_revision FROM pairs WHERE pair_id = ? LIMIT 1`)
        .bind(pairId).first();
      return json({ revision: Number(result?.record_revision || 0) }, 200, origin);
    }
    const cursorValue = search.get("before");
    let sql = `SELECT entry_id, author_uid, version, salt, iv, ciphertext, created_at
      FROM entries WHERE pair_id = ?`;
    const bindings = [pairId];
    if (cursorValue) {
      const cursor = /^(\d{1,16}):([0-9a-f-]{36})$/i.exec(cursorValue);
      if (!cursor) return json({ error: "Invalid record cursor" }, 400, origin);
      sql += " AND (created_at < ? OR (created_at = ? AND entry_id < ?))";
      bindings.push(Number(cursor[1]), Number(cursor[1]), cursor[2]);
    }
    sql += " ORDER BY created_at DESC, entry_id DESC LIMIT 201";
    const result = await env.DB.prepare(sql).bind(...bindings).all();
    const descending = result.results || [];
    const hasMore = descending.length > 200;
    const page = descending.slice(0, 200);
    const nextCursor = hasMore && page.length
      ? String(page[page.length - 1].created_at) + ":" + page[page.length - 1].entry_id
      : null;
    page.sort((a, b) => Number(a.created_at) - Number(b.created_at) ||
      String(a.entry_id).localeCompare(String(b.entry_id)));
    return json({ entries: page, nextCursor }, 200, origin);
  }

  if (request.method === "POST") {
    const body = await readJson(request, 48_000);
    if (!validateRecordEnvelope(body) || Object.keys(body).sort().join(",") !== "ciphertext,iv,salt,version") {
      return json({ error: "Invalid encrypted record" }, 400, origin);
    }
    const newEntryId = crypto.randomUUID();
    const createdAt = Date.now();
    const windowStart = Math.floor(createdAt / 3_600_000) * 3_600_000;
    const rate = rateLimitStatement(uid, "entry_create", windowStart);
    const results = await env.DB.batch([
      env.DB.prepare(rate.sql).bind(...rate.params),
      env.DB.prepare(`INSERT INTO entries (entry_id, pair_id, author_uid, version, salt, iv, ciphertext, created_at)
        SELECT ?, ?, ?, 1, ?, ?, ?, ?
        WHERE (SELECT count FROM rate_limits WHERE uid = ? AND action = 'entry_create') <= 120`)
        .bind(newEntryId, pairId, uid, body.salt, body.iv, body.ciphertext, createdAt, uid),
      env.DB.prepare(`UPDATE pairs SET record_revision = record_revision + 1
        WHERE pair_id = ? AND EXISTS (SELECT 1 FROM entries WHERE pair_id = ? AND entry_id = ?)`)
        .bind(pairId, pairId, newEntryId)
    ]);
    if ((results[1]?.meta?.changes || 0) !== 1) {
      const count = Number(results[0]?.results?.[0]?.count || 0);
      if (count > 120) return json({ error: "Diary save limit reached. Try again later." }, 429, origin);
      throw new Error("Encrypted record could not be saved");
    }
    return json({ entryId: newEntryId, authorUid: uid, createdAt }, 201, origin);
  }
  return json({ error: "Method not allowed" }, 405, origin);
}

async function pairDeletion(request, env, uid, pairId, action) {
  if (!UUID_RE.test(pairId)) {
    return json({ error: "Invalid pair ID" }, 400, request.headers.get("origin") || "");
  }
  const member = await pairMembership(env, pairId, uid);
  if (!member) return json({ error: "Private space not found" }, 404, request.headers.get("origin") || "");

  const origin = request.headers.get("origin") || "";
  if (action === "delete" && request.method === "POST") {
    // Either member can end this one space. Every delete is scoped to its pair ID
    // and verified active membership; other spaces belonging to either account survive.
    const memberScope = `EXISTS (
      SELECT 1 FROM pairs
      WHERE pair_id = ? AND status = 'active' AND (owner_uid = ? OR partner_uid = ?)
    )`;
    const results = await env.DB.batch([
      env.DB.prepare("DELETE FROM pair_deletion_confirmations WHERE pair_id = ? AND " + memberScope)
        .bind(pairId, pairId, uid, uid),
      env.DB.prepare("DELETE FROM entries WHERE pair_id = ? AND " + memberScope)
        .bind(pairId, pairId, uid, uid),
      env.DB.prepare("DELETE FROM media WHERE pair_id = ? AND " + memberScope)
        .bind(pairId, pairId, uid, uid),
      env.DB.prepare("DELETE FROM invitations WHERE pair_id = ? AND " + memberScope)
        .bind(pairId, pairId, uid, uid),
      env.DB.prepare("DELETE FROM pair_deletions WHERE pair_id = ? AND " + memberScope)
        .bind(pairId, pairId, uid, uid),
      env.DB.prepare("DELETE FROM pair_key_backups WHERE pair_id = ? AND " + memberScope)
        .bind(pairId, pairId, uid, uid),
      env.DB.prepare(`DELETE FROM pairs WHERE pair_id = ? AND status = 'active'
        AND (owner_uid = ? OR partner_uid = ?)`)
        .bind(pairId, uid, uid)
    ]);
    if ((results[6]?.meta?.changes || 0) !== 1) {
      return json({ error: "This private space has already ended or is no longer available." }, 409, origin);
    }
    return json({ deleted: true }, 200, origin);
  }

  if (action === "get" && request.method === "GET") {
    const deletion = await env.DB.prepare(
      "SELECT requester_uid, requested_at FROM pair_deletions WHERE pair_id = ? LIMIT 1"
    ).bind(pairId).first();
    return json({ deletion: deletion || null }, 200, origin);
  }

  if (action === "request" && request.method === "POST") {
    const requestedAt = Date.now();
    const result = await env.DB.prepare(`INSERT INTO pair_deletions (pair_id, requester_uid, requested_at)
      SELECT ?, ?, ? WHERE NOT EXISTS (
        SELECT 1 FROM pair_deletions WHERE pair_id = ?
      )`).bind(pairId, uid, requestedAt, pairId).run();
    if ((result.meta?.changes || 0) !== 1) {
      return json({ error: "A deletion request is already pending." }, 409, origin);
    }
    return json({ deletion: { requester_uid: uid, requested_at: requestedAt } }, 201, origin);
  }

  if (action === "cancel" && request.method === "POST") {
    const result = await env.DB.prepare(
      "DELETE FROM pair_deletions WHERE pair_id = ? AND requester_uid = ?"
    ).bind(pairId, uid).run();
    if ((result.meta?.changes || 0) !== 1) {
      return json({ error: "There is no deletion request from this account to cancel." }, 409, origin);
    }
    return json({ deletion: null, cancelled: true }, 200, origin);
  }

  if (action === "decline" && request.method === "POST") {
    const result = await env.DB.prepare(
      "DELETE FROM pair_deletions WHERE pair_id = ? AND requester_uid <> ?"
    ).bind(pairId, uid).run();
    if ((result.meta?.changes || 0) !== 1) {
      return json({ error: "There is no deletion request from the other participant to decline." }, 409, origin);
    }
    return json({ deletion: null, declined: true }, 200, origin);
  }

  if (action === "confirm" && request.method === "POST") {
    // The confirmation row has no FK so it can authorize deleting the pair row
    // after dependent rows and the FK-backed request row have been removed.
    // All statements run in one D1 batch transaction. Cancellation/decline and
    // confirmation therefore cannot race into an unauthorized deletion.
    const results = await env.DB.batch([
      env.DB.prepare("DELETE FROM pair_deletion_confirmations WHERE pair_id = ?").bind(pairId),
      env.DB.prepare(`INSERT INTO pair_deletion_confirmations
        (pair_id, requester_uid, confirmed_by_uid, confirmed_at)
        SELECT pair_id, requester_uid, ?, ? FROM pair_deletions
        WHERE pair_id = ? AND requester_uid <> ?`).bind(uid, Date.now(), pairId, uid),
      env.DB.prepare(`DELETE FROM entries WHERE pair_id = ?
        AND EXISTS (SELECT 1 FROM pair_deletion_confirmations
          WHERE pair_id = ? AND confirmed_by_uid = ? AND requester_uid <> ?)`)
        .bind(pairId, pairId, uid, uid),
      env.DB.prepare(`DELETE FROM media WHERE pair_id = ?
        AND EXISTS (SELECT 1 FROM pair_deletion_confirmations
          WHERE pair_id = ? AND confirmed_by_uid = ? AND requester_uid <> ?)`)
        .bind(pairId, pairId, uid, uid),
      env.DB.prepare(`DELETE FROM invitations WHERE pair_id = ?
        AND EXISTS (SELECT 1 FROM pair_deletion_confirmations
          WHERE pair_id = ? AND confirmed_by_uid = ? AND requester_uid <> ?)`)
        .bind(pairId, pairId, uid, uid),
      env.DB.prepare(`DELETE FROM pair_deletions WHERE pair_id = ?
        AND EXISTS (SELECT 1 FROM pair_deletion_confirmations
          WHERE pair_id = ? AND confirmed_by_uid = ? AND requester_uid <> ?)`)
        .bind(pairId, pairId, uid, uid),
      env.DB.prepare("DELETE FROM pair_key_backups WHERE pair_id = ?").bind(pairId),
      env.DB.prepare(`DELETE FROM pairs WHERE pair_id = ? AND status = 'active'
        AND EXISTS (SELECT 1 FROM pair_deletion_confirmations
          WHERE pair_id = ? AND confirmed_by_uid = ? AND requester_uid <> ?)`)
        .bind(pairId, pairId, uid, uid),
      env.DB.prepare("DELETE FROM pair_deletion_confirmations WHERE pair_id = ? AND confirmed_by_uid = ?")
        .bind(pairId, uid)
    ]);
    if ((results[1]?.meta?.changes || 0) !== 1 || (results[7]?.meta?.changes || 0) !== 1) {
      return json({ error: "Both participants must agree before the private space can be deleted." }, 409, origin);
    }
    return json({ deleted: true }, 200, origin);
  }

  return json({ error: "Method not allowed" }, 405, origin);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("origin") || "";
    if (request.method === "OPTIONS") {
      if (!isAllowedOrigin(origin)) return json({ error: "Origin is not allowed" }, 403);
      return json({ ok: true }, 204, origin);
    }
    if (origin && !isAllowedOrigin(origin)) return json({ error: "Origin is not allowed" }, 403);
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "project-two-api", version: 1 }, 200, origin);
    }

    try {
      requireDb(env);
      const identity = await authenticate(request, env);
      const { uid } = identity;
      if (request.method === "POST" && url.pathname === "/v1/invitations") {
        return await createInvitation(request, env, identity);
      }
      if (request.method === "POST" && url.pathname === "/v1/invitations/check") {
        return await checkInvitation(request, env, identity);
      }
      if (request.method === "POST" && url.pathname === "/v1/invitations/redeem") {
        return await redeemInvitation(request, env, identity);
      }
      if (request.method === "GET" && url.pathname === "/v1/pairs") {
        return await listPairs(request, env, identity);
      }
      const keyBackupMatch = /^\/v1\/pairs\/([^/]+)\/key-backup$/.exec(url.pathname);
      if (keyBackupMatch && (request.method === "GET" || request.method === "PUT")) {
        return await pairKeyBackup(request, env, uid, keyBackupMatch[1]);
      }
      const invitationRevokeMatch = /^\/v1\/pairs\/([^/]+)\/invitation$/.exec(url.pathname);
      if (invitationRevokeMatch && request.method === "DELETE") {
        return await revokePendingInvitation(request, env, uid, invitationRevokeMatch[1]);
      }
      const deletionMatch = /^\/v1\/pairs\/([^/]+)\/deletion(?:\/(request|cancel|decline|confirm|delete))?$/.exec(url.pathname);
      if (deletionMatch) {
        const action = deletionMatch[2] || "get";
        return await pairDeletion(request, env, uid, deletionMatch[1], action);
      }
      const mediaCollectionMatch = /^\/v1\/pairs\/([^/]+)\/media$/.exec(url.pathname);
      if (mediaCollectionMatch && (request.method === "GET" || request.method === "POST")) {
        return await pairMedia(request, env, uid, mediaCollectionMatch[1]);
      }
      const mediaItemMatch = /^\/v1\/pairs\/([^/]+)\/media\/([^/]+)$/.exec(url.pathname);
      if (mediaItemMatch && (request.method === "GET" || request.method === "DELETE")) {
        return await pairMedia(request, env, uid, mediaItemMatch[1], mediaItemMatch[2]);
      }
      const exportMatch = /^\/v1\/pairs\/([^/]+)\/export$/.exec(url.pathname);
      if (exportMatch && request.method === "GET") {
        return await exportPair(request, env, uid, exportMatch[1]);
      }
      const entryItemMatch = /^\/v1\/pairs\/([^/]+)\/entries\/([^/]+)$/.exec(url.pathname);
      if (entryItemMatch && (request.method === "DELETE" || request.method === "PUT")) {
        return await pairEntries(request, env, uid, entryItemMatch[1], entryItemMatch[2]);
      }
      const entriesMatch = /^\/v1\/pairs\/([^/]+)\/entries$/.exec(url.pathname);
      if (entriesMatch && (request.method === "GET" || request.method === "POST")) {
        return await pairEntries(request, env, uid, entriesMatch[1]);
      }
      return json({ error: "Not found" }, 404, origin);
    } catch (error) {
      const status = error?.status || 500;
      // Deliberately do not log request bodies, tokens, ciphertext or private content.
      return json({ error: status < 500 ? error.message : "Service temporarily unavailable" }, status, origin);
    }
  }
};

