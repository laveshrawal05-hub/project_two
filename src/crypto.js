// Browser-side encryption primitives. The 256-bit pair secret is created locally
// and transferred privately between the two participants. Never upload or log it.
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function fromBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("Invalid encrypted record encoding.");
  }
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}
async function deriveKey(secret, salt, pairId) {
  let material;
  if (typeof secret === "string") {
    if (fromBase64Url(secret).length !== 32) throw new Error("The pair secret is invalid.");
    material = await crypto.subtle.importKey(
      "raw", fromBase64Url(secret), "HKDF", false, ["deriveKey"]
    );
  } else if (
    secret && typeof secret === "object" &&
    secret.type === "secret" &&
    secret.algorithm?.name === "HKDF" &&
    secret.extractable === false &&
    Array.from(secret.usages || []).includes("deriveKey")
  ) {
    material = secret;
  } else {
    throw new Error("The pair secret is invalid.");
  }
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt, info: encoder.encode("project-two:v1:" + pairId) },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}
export function generatePairSecret() {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}
export async function encryptJson(value, secret, pairId) {
  if (typeof pairId !== "string" || !pairId) throw new Error("A pair ID is required.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(secret, salt, pairId);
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
  if (!envelope || envelope.version !== 1 || typeof pairId !== "string" || !pairId) {
    throw new Error("Unsupported encrypted record.");
  }
  const salt = fromBase64Url(envelope.salt);
  const iv = fromBase64Url(envelope.iv);
  const ciphertext = fromBase64Url(envelope.ciphertext);
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16) {
    throw new Error("Invalid encrypted record.");
  }
  const key = await deriveKey(secret, salt, pairId);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(pairId), tagLength: 128 },
    key,
    ciphertext
  );
  return JSON.parse(decoder.decode(plaintext));
}

export async function encryptBytes(value, secret, pairId) {
  const plaintext = value instanceof Uint8Array ? value : new Uint8Array(value);
  if (plaintext.length < 1 || plaintext.length > 1_050_000) {
    throw new Error("Photo is empty or exceeds the encrypted upload limit.");
  }
  if (typeof pairId !== "string" || !pairId) throw new Error("A pair ID is required.");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(secret, salt, pairId);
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

export async function decryptBytes(envelope, secret, pairId) {
  if (!envelope || envelope.version !== 1 || typeof pairId !== "string" || !pairId) {
    throw new Error("Unsupported encrypted photo.");
  }
  const salt = fromBase64Url(envelope.salt);
  const iv = fromBase64Url(envelope.iv);
  const ciphertext = fromBase64Url(envelope.ciphertext);
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 17 || ciphertext.length > 1_050_016) {
    throw new Error("Invalid encrypted photo.");
  }
  const key = await deriveKey(secret, salt, pairId);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(pairId), tagLength: 128 },
    key,
    ciphertext
  );
  if (plaintext.byteLength > 1_050_000) throw new Error("Decrypted photo exceeds the supported size.");
  return new Uint8Array(plaintext);
}
