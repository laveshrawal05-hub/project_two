const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}
function fromBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("Invalid invitation secret.");
  }
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}

export function generateInviteToken() {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

// This ID is visible to the pairing backend; the separate invite token above
// stays only in the URL fragment and is never sent to the backend.
export function generateInviteId() {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

function toHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

// The backend receives only a one-way proof derived from the fragment secret.
// It stores a second hash of this proof, so the database never stores a reusable
// redemption proof or the underlying invitation secret.
export async function deriveInviteProof(inviteToken) {
  const tokenBytes = fromBase64Url(inviteToken);
  if (tokenBytes.length !== 32) throw new Error("Invalid invitation secret.");
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", tokenBytes)));
}

export async function deriveInviteProofHash(inviteToken) {
  const proof = await deriveInviteProof(inviteToken);
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(proof))));
}

async function inviteWrappingKey(inviteToken, salt, pairId) {
  const tokenBytes = fromBase64Url(inviteToken);
  if (tokenBytes.length !== 32 || typeof pairId !== "string" || !pairId) {
    throw new Error("Invalid invitation secret or pair ID.");
  }
  const material = await crypto.subtle.importKey("raw", tokenBytes, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt, info: encoder.encode("project-two:invite:v1:" + pairId) },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

// The backend receives only this authenticated ciphertext. The invite token
// is a high-entropy one-time bearer secret shared directly between participants.
export async function encryptPairSecretForInvite(pairSecret, inviteToken, pairId) {
  const secretBytes = fromBase64Url(pairSecret);
  if (secretBytes.length !== 32) throw new Error("Invalid pair secret.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await inviteWrappingKey(inviteToken, salt, pairId);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode("project-two:invite:v1:" + pairId), tagLength: 128 },
    key,
    secretBytes
  );
  return { version: 1, salt: toBase64Url(salt), iv: toBase64Url(iv), ciphertext: toBase64Url(new Uint8Array(ciphertext)) };
}

export async function decryptPairSecretFromInvite(envelope, inviteToken, pairId) {
  if (!envelope || envelope.version !== 1) throw new Error("Unsupported invitation key envelope.");
  const salt = fromBase64Url(envelope.salt);
  const iv = fromBase64Url(envelope.iv);
  const ciphertext = fromBase64Url(envelope.ciphertext);
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length !== 48) {
    throw new Error("Invalid invitation key envelope.");
  }
  const key = await inviteWrappingKey(inviteToken, salt, pairId);
  const secret = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode("project-two:invite:v1:" + pairId), tagLength: 128 },
    key,
    ciphertext
  );
  return toBase64Url(new Uint8Array(secret));
}
