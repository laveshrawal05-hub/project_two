const DB_NAME = "project-two-private-keys";
const STORE_NAME = "pair-keys";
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
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME, { keyPath: "pairId" });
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
  return Boolean(record?.key && record.key.extractable === false);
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
