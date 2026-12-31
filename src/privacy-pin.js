// Device-local quick privacy PIN. This is a screen lock, not the diary's encryption key.
const ITERATIONS = 600_000;
const encoder = new TextEncoder();

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("Invalid local privacy PIN record.");
  }
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}

export function isValidPrivacyPin(pin) {
  return typeof pin === "string" && /^\d{4,6}$/.test(pin);
}

export async function createPrivacyPinConfig(pin) {
  if (!isValidPrivacyPin(pin)) {
    throw new Error("Choose a PIN containing 4 to 6 digits.");
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const material = await crypto.subtle.importKey(
    "raw", encoder.encode(pin), "PBKDF2", false, ["deriveBits"]
  );
  const verifier = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    material,
    256
  ));
  return {
    version: 1,
    iterations: ITERATIONS,
    salt: toBase64Url(salt),
    verifier: toBase64Url(verifier)
  };
}

export async function verifyPrivacyPinConfig(pin, config) {
  if (!isValidPrivacyPin(pin) || !config || config.version !== 1 ||
      config.iterations !== ITERATIONS) return false;
  let salt, expected;
  try {
    salt = fromBase64Url(config.salt);
    expected = fromBase64Url(config.verifier);
  } catch {
    return false;
  }
  if (salt.length !== 16 || expected.length !== 32) return false;
  const material = await crypto.subtle.importKey(
    "raw", encoder.encode(pin), "PBKDF2", false, ["deriveBits"]
  );
  const actual = new Uint8Array(await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    material,
    256
  ));
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= actual[i] ^ expected[i];
  return difference === 0;
}
