const encoder = new TextEncoder();
const decoder = new TextDecoder();
const ITERATIONS = 310_000;

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/g, "");
}
function fromBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("Invalid encrypted recovery file.");
  }
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}
function validatePairSecret(pairSecret) {
  const bytes = fromBase64Url(pairSecret);
  if (bytes.length !== 32) throw new Error("The pair encryption key is invalid.");
  return bytes;
}
function validatePassphrase(passphrase) {
  if (typeof passphrase !== "string" || passphrase.length < 12 || passphrase.length > 256) {
    throw new Error("Use a recovery passphrase between 12 and 256 characters.");
  }
}

async function deriveBackupKey(passphrase, salt) {
  const material = await crypto.subtle.importKey(
    "raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

export async function createEncryptedKeyBackup(pairId, pairSecret, passphrase) {
  if (typeof pairId !== "string" || !pairId) throw new Error("A pair ID is required.");
  validatePassphrase(passphrase);
  const rawSecret = validatePairSecret(pairSecret);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveBackupKey(passphrase, salt);
  const ciphertext = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv,
      additionalData: encoder.encode("project-two:key-backup:v1:" + pairId),
      tagLength: 128
    },
    key,
    rawSecret
  );
  return JSON.stringify({
    format: "project-two-key-backup",
    version: 1,
    pairId,
    kdf: "PBKDF2-SHA-256",
    iterations: ITERATIONS,
    salt: toBase64Url(salt),
    iv: toBase64Url(iv),
    ciphertext: toBase64Url(new Uint8Array(ciphertext))
  }, null, 2);
}

export async function restoreEncryptedKeyBackup(backupText, passphrase, expectedPairId = null) {
  validatePassphrase(passphrase);
  if (typeof backupText !== "string" || backupText.length > 4096) {
    throw new Error("The recovery file is invalid or too large.");
  }
  let backup;
  try { backup = JSON.parse(backupText); }
  catch { throw new Error("The recovery file is not valid JSON."); }
  const expectedKeys = "ciphertext,format,iterations,iv,kdf,pairId,salt,version";
  if (!backup || typeof backup !== "object" || Array.isArray(backup) ||
      Object.keys(backup).sort().join(",") !== expectedKeys ||
      backup.format !== "project-two-key-backup" ||
      backup.version !== 1 ||
      backup.kdf !== "PBKDF2-SHA-256" ||
      backup.iterations !== ITERATIONS ||
      typeof backup.pairId !== "string" || !backup.pairId ||
      (expectedPairId && backup.pairId !== expectedPairId)) {
    throw new Error("This recovery file is invalid or belongs to another private space.");
  }

  const salt = fromBase64Url(backup.salt);
  const iv = fromBase64Url(backup.iv);
  const ciphertext = fromBase64Url(backup.ciphertext);
  if (salt.length !== 16 || iv.length !== 12 || ciphertext.length !== 48) {
    throw new Error("The recovery file is incomplete or damaged.");
  }
  const key = await deriveBackupKey(passphrase, salt);
  let plaintext;
  try {
    plaintext = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: encoder.encode("project-two:key-backup:v1:" + backup.pairId),
        tagLength: 128
      },
      key,
      ciphertext
    );
  } catch {
    throw new Error("The recovery passphrase is incorrect or the file was modified.");
  }
  const pairSecret = toBase64Url(new Uint8Array(plaintext));
  validatePairSecret(pairSecret);
  return { pairId: backup.pairId, pairSecret };
}
