// Encrypted shared records for Project Two.
// This module deliberately accepts the pair secret from the caller. It never
// persists, transmits, or logs the secret. Callers must obtain it through the
// separately verified pair-key exchange/recovery flow.
import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { encryptJson, decryptJson } from "./crypto.js";

const MAX_TEXT_LENGTH = 20_000;
const ALLOWED_TYPES = new Set(["diary", "chat"]);

function assertIdentity({ pairId, uid, pairSecret }) {
  if (typeof pairId !== "string" || !pairId.trim()) throw new Error("An active pair is required.");
  if (typeof uid !== "string" || !uid.trim()) throw new Error("A signed-in user is required.");
  if (typeof pairSecret !== "string" || !pairSecret) throw new Error("The pair encryption key is unavailable.");
}

function validatePayload(type, payload) {
  if (!ALLOWED_TYPES.has(type)) throw new Error("Unsupported private record type.");
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("A record payload is required.");
  }
  for (const [key, value] of Object.entries(payload)) {
    if (typeof value !== "string" || value.length > MAX_TEXT_LENGTH) {
      throw new Error(`Invalid private field: ${key}`);
    }
  }
  if (type === "diary" && (!payload.title?.trim() || !payload.body?.trim())) {
    throw new Error("A diary entry needs a title and memory.");
  }
  if (type === "chat" && !payload.body?.trim()) {
    throw new Error("A message cannot be empty.");
  }
}

// Firestore sees only the authenticated author, server timestamp, and
// authenticated ciphertext envelope. Record type/title/body remain encrypted.
export async function addPrivateRecord({ db, pairId, uid, pairSecret, type, payload }) {
  assertIdentity({ pairId, uid, pairSecret });
  validatePayload(type, payload);
  if (!db) throw new Error("Firestore is not configured.");

  const encrypted = await encryptJson({ type, payload }, pairSecret, pairId);
  const record = {
    version: encrypted.version,
    salt: encrypted.salt,
    iv: encrypted.iv,
    ciphertext: encrypted.ciphertext,
    authorUid: uid,
    createdAt: serverTimestamp()
  };
  return addDoc(collection(db, "pairs", pairId, "entries"), record);
}

// Decryption is intentionally performed in the participant's browser. A
// single malformed/tampered record is surfaced as an error, not silently
// rendered as plaintext or skipped.
export function watchPrivateRecords({ db, pairId, uid, pairSecret, onRecords, onError }) {
  assertIdentity({ pairId, uid, pairSecret });
  if (!db) throw new Error("Firestore is not configured.");
  if (typeof onRecords !== "function") throw new Error("A records callback is required.");

  const recordsQuery = query(
    collection(db, "pairs", pairId, "entries"),
    orderBy("createdAt", "asc")
  );

  return onSnapshot(recordsQuery, async snapshot => {
    try {
      const records = await Promise.all(snapshot.docs.map(async item => {
        const data = item.data();
        const decrypted = await decryptJson({
          version: data.version,
          salt: data.salt,
          iv: data.iv,
          ciphertext: data.ciphertext
        }, pairSecret, pairId);
        if (!decrypted || !ALLOWED_TYPES.has(decrypted.type) ||
            !decrypted.payload || typeof decrypted.payload !== "object") {
          throw new Error("An encrypted record has an invalid payload.");
        }
        return {
          id: item.id,
          authorUid: data.authorUid,
          createdAt: data.createdAt?.toDate?.() ?? null,
          type: decrypted.type,
          ...decrypted.payload
        };
      }));
      onRecords(records);
    } catch (error) {
      if (typeof onError === "function") onError(error);
    }
  }, error => {
    if (typeof onError === "function") onError(error);
  });
}
