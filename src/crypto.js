// Client-side encryption primitives for Project Two.
// The shared secret must be generated with generatePairSecret() and exchanged
// between the two participants through a trusted out-of-band channel.
// Never send the secret to Firebase or log it.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const PBKDF2_ITERATIONS = 310_000;

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function deriveKey(secret, salt) {
  if (typeof secret !== "string" || secret.length < 32) {
    throw new Error("The pair secret is invalid or too short.");
  }
  const material = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), "PBKDF2", false, ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function generatePairSecret() {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function encryptJson(value, secret, pairId) {
  if (!pairId) throw new Error("A pair ID is required.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(secret, salt);
  const plaintext = encoder.encode(JSON.stringify(value));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(pairId), tagLength: 128 },
    key,
    plaintext
  );
  return {
    version: 1,
    salt: toBase64Url(salt),
    iv: toBase64Url(iv),
    ciphertext: toBase64Url(new Uint8Array(ciphertext))
  };
}

export async function decryptJson(envelope, secret, pairId) {
  if (!envelope || envelope.version !== 1 || !pairId) {
    throw new Error("Unsupported encrypted record.");
  }
  const salt = fromBase64Url(envelope.salt);
  const iv = fromBase64Url(envelope.iv);
  const ciphertext = fromBase64Url(envelope.ciphertext);
  const key = await deriveKey(secret, salt);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(pairId), tagLength: 128 },
    key,
    ciphertext
  );
  return JSON.parse(decoder.decode(plaintext));
}
