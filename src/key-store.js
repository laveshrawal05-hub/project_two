const DB_NAME = "project-two-private-keys";
const STORE_NAME = "pair-keys";
const DEVICE_STORE_NAME = "device-meta";
const DEVICE_RECORD_KEY = "browser-device-id";
const DEVICE_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
import { createPrivacyPinConfig, verifyPrivacyPinConfig } from "./privacy-pin.js";

const encoder = new TextEncoder();

function fromBase64Url(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("Invalid pair secret.");
  }
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}

function openDatabase() {
  if (!globalThis.indexedDB) throw new Error("This browser does not support secure local key storage.");
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 2);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: "pairId" });
      }
      if (!request.result.objectStoreNames.contains(DEVICE_STORE_NAME)) {
        request.result.createObjectStore(DEVICE_STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error("Could not open private key storage."));
  });
}

function transactionRequest(db, mode, action) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode);
    const request = action(transaction.objectStore(STORE_NAME));
    request.onsuccess = () => resolve(request.result ?? null);
    request.onerror = () => reject(new Error("Private key storage operation failed."));
    transaction.onabort = () => reject(new Error("Private key storage transaction was aborted."));
  }).finally(() => db.close());
}

// A random, origin-scoped browser ID helps detect when two Google accounts
// joined a pair from the same browser profile. It is not a hardware fingerprint
// and cannot identify a person or reliably recognize other browsers/devices.
export async function getOrCreateDeviceId() {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(DEVICE_STORE_NAME, "readwrite");
      const store = transaction.objectStore(DEVICE_STORE_NAME);
      let deviceId = null;
      const request = store.get(DEVICE_RECORD_KEY);
      request.onsuccess = () => {
        const existing = request.result?.deviceId;
        if (typeof existing === "string" && DEVICE_ID_RE.test(existing)) {
          deviceId = existing;
          return;
        }
        try {
          deviceId = crypto.randomUUID();
          store.put({ key: DEVICE_RECORD_KEY, deviceId, createdAt: Date.now() });
        } catch {
          transaction.abort();
        }
      };
      request.onerror = () => transaction.abort();
      transaction.oncomplete = () => resolve(deviceId);
      transaction.onerror = () => reject(new Error("Could not read this browser's local identity."));
      transaction.onabort = () => reject(new Error("Could not create this browser's local identity."));
    });
  } finally {
    db.close();
  }
}

// The raw pair secret is imported as a non-extractable HKDF CryptoKey before
// persistence. IndexedDB stores the CryptoKey, not the base64 secret string.
export async function storePairSecret(pairId, pairSecret) {
  if (typeof pairId !== "string" || !pairId) throw new Error("A pair ID is required.");
  const raw = fromBase64Url(pairSecret);
  if (raw.length !== 32) throw new Error("The pair secret must contain 256 bits.");
  const key = await crypto.subtle.importKey("raw", raw, "HKDF", false, ["deriveKey"]);
  const db = await openDatabase();
  await transactionRequest(db, "readwrite", store => store.put({
    pairId,
    key,
    createdAt: Date.now()
  }));
}

// Keep a pending one-time invitation on this device across tabs and reloads.
// The bearer URL is retained only in IndexedDB and is discarded at its 24-hour expiry.
async function updatePairRecord(pairId, update) {
  if (typeof pairId !== "string" || !pairId) throw new Error("A pair ID is required.");
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, "readwrite");
      const store = transaction.objectStore(STORE_NAME);
      let failure = null;
      const request = store.get(pairId);
      request.onsuccess = () => {
        const record = request.result;
        if (!record?.key || record.key.extractable !== false || record.key.algorithm?.name !== "HKDF") {
          failure = new Error("The private key for this invitation is not available on this device.");
          transaction.abort();
          return;
        }
        try {
          store.put(update(record));
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
      request.onerror = () => {
        failure = new Error("Could not read the private invitation record.");
        transaction.abort();
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(failure || new Error("Private invitation storage failed."));
      transaction.onabort = () => reject(failure || new Error("Private invitation storage was aborted."));
    });
  } finally {
    db.close();
  }
}

export async function storePendingInvite(pairId, inviteUrl, expiresAt) {
  if (typeof inviteUrl !== "string" || inviteUrl.length > 4096) {
    throw new Error("Invalid invitation link.");
  }
  const parsed = new URL(inviteUrl);
  const params = new URLSearchParams(parsed.hash.replace(/^#/, ""));
  if (!/^https:$/.test(parsed.protocol) ||
      !/^[A-Za-z0-9_-]{43}$/.test(params.get("invite") || "") ||
      !/^[A-Za-z0-9_-]{43}$/.test(params.get("secret") || "")) {
    throw new Error("Invalid invitation link.");
  }
  const expiry = Number(expiresAt);
  if (!Number.isFinite(expiry) || expiry <= Date.now() || expiry > Date.now() + 24 * 60 * 60 * 1000 + 60_000) {
    throw new Error("This invitation has expired or has an invalid expiry time.");
  }
  await updatePairRecord(pairId, record => ({
    ...record,
    inviteUrl,
    inviteExpiresAt: expiry
  }));
}

export async function getPendingInvite(pairId) {
  const db = await openDatabase();
  const record = await transactionRequest(db, "readonly", store => store.get(pairId));
  if (!record?.inviteUrl || !Number.isFinite(record.inviteExpiresAt) || record.inviteExpiresAt <= Date.now()) {
    if (record?.inviteUrl || record?.inviteExpiresAt) {
      await clearPendingInvite(pairId).catch(() => {});
    }
    return null;
  }
  try {
    const parsed = new URL(record.inviteUrl);
    const params = new URLSearchParams(parsed.hash.replace(/^#/, ""));
    if (parsed.protocol !== "https:" ||
        !/^[A-Za-z0-9_-]{43}$/.test(params.get("invite") || "") ||
        !/^[A-Za-z0-9_-]{43}$/.test(params.get("secret") || "")) {
      await clearPendingInvite(pairId).catch(() => {});
      return null;
    }
  } catch {
    await clearPendingInvite(pairId).catch(() => {});
    return null;
  }
  return { url: record.inviteUrl, expiresAt: record.inviteExpiresAt };
}

export async function clearPendingInvite(pairId) {
  await updatePairRecord(pairId, record => {
    const next = { ...record };
    delete next.inviteUrl;
    delete next.inviteExpiresAt;
    return next;
  });
}

export async function getPairSecretKey(pairId) {
  const db = await openDatabase();
  const record = await transactionRequest(db, "readonly", store => store.get(pairId));
  if (!record?.key || record.key.extractable !== false || record.key.algorithm?.name !== "HKDF") {
    throw new Error("The private key for this space is not available on this device.");
  }
  return record.key;
}

export async function removePairSecret(pairId) {
  const db = await openDatabase();
  await transactionRequest(db, "readwrite", store => store.delete(pairId));
}

export async function hasPairSecret(pairId) {
  const db = await openDatabase();
  const record = await transactionRequest(db, "readonly", store => store.get(pairId));
  return Boolean(
    record?.key &&
    record.key.extractable === false &&
    record.key.algorithm?.name === "HKDF" &&
    Array.from(record.key.usages || []).includes("deriveKey")
  );
}


export async function getPrivacyPinConfig(pairId) {
  if (typeof pairId !== "string" || !pairId) throw new Error("A pair ID is required.");
  const db = await openDatabase();
  const record = await transactionRequest(db, "readonly", store => store.get(pairId));
  const config = record?.privacyPin;
  if (!config) return null;
  if (config.version !== 1 || config.iterations !== 600_000 ||
      typeof config.salt !== "string" || typeof config.verifier !== "string") {
    throw new Error("The local privacy PIN record is damaged. Restore this device's private key from its backup.");
  }
  return config;
}

// The PIN verifier stays in this browser's IndexedDB; it is never synced.
export async function setPrivacyPin(pairId, pin) {
  const config = await createPrivacyPinConfig(pin);
  await updatePairRecord(pairId, record => ({ ...record, privacyPin: config }));
}

export async function verifyPrivacyPin(pairId, pin) {
  const config = await getPrivacyPinConfig(pairId);
  if (!config) return false;
  return verifyPrivacyPinConfig(pin, config);
}

export async function clearPrivacyPin(pairId) {
  await updatePairRecord(pairId, record => {
    const next = { ...record };
    delete next.privacyPin;
    return next;
  });
}

export async function ensureKeyStoreAvailable() {
  const probeId = "__key-store-probe__" + crypto.randomUUID();
  const raw = crypto.getRandomValues(new Uint8Array(32));
  const key = await crypto.subtle.importKey("raw", raw, "HKDF", false, ["deriveKey"]);
  const db = await openDatabase();
  await transactionRequest(db, "readwrite", store => store.put({
    pairId: probeId,
    key,
    createdAt: Date.now()
  }));
  try {
    const stored = await getPairSecretKey(probeId);
    if (!stored || stored.extractable !== false) throw new Error("Secure key persistence is unavailable.");
  } finally {
    await removePairSecret(probeId);
  }
  return true;
}
