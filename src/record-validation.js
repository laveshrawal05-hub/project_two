import { ENTRY_DOCUMENT_PREFIX, decodeEntryDocument, entryBodyPlainText } from "./diary-entry.js";

const MAX_TEXT_LENGTH = 20_000;
const ALLOWED_FIELDS = {
  diary: new Set(["title", "body"]),
  chat: new Set(["body"]),
  profile: new Set(["displayName"])
};

export function validatePrivatePayload(type, payload) {
  const allowed = ALLOWED_FIELDS[type];
  if (!allowed) throw new Error("Unsupported private record type.");
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("A record payload is required.");
  }
  const keys = Object.keys(payload);
  if (keys.length !== allowed.size || keys.some(key => !allowed.has(key))) {
    throw new Error("The private record contains unexpected fields.");
  }
  for (const key of keys) {
    const value = payload[key];
    if (typeof value !== "string") {
      throw new Error(`Invalid private field: ${key}`);
    }
    if (key === "body" && value.startsWith(ENTRY_DOCUMENT_PREFIX)) {
      const entryDocument = decodeEntryDocument(value);
      if (entryBodyPlainText(value).length > MAX_TEXT_LENGTH) {
        throw new Error("This diary entry is too long.");
      }
      const containsContent = entryDocument.o.length > 0 ||
        entryDocument.b.some(block => block.r.length > 0);
      if (!containsContent) throw new Error("Private field body cannot be empty.");
    } else if (value.length > MAX_TEXT_LENGTH) {
      throw new Error(`Invalid private field: ${key}`);
    }
    // Diary titles are explicitly optional in the UI; the body remains required.
    if (!(type === "diary" && key === "title") && !value.trim()) {
      throw new Error(`Private field ${key} cannot be empty.`);
    }
  }
  if (type === "profile" && (payload.displayName.length > 40 || !payload.displayName.trim())) {
    throw new Error("Choose a display name between 1 and 40 characters.");
  }
  // The Worker/D1 envelope allows at most 40,000 base64url ciphertext chars.
  // 28 KB of UTF-8 plaintext (including encrypted type/JSON overhead) stays
  // safely below that limit after AES-GCM tag and base64url encoding.
  const encodedBytes = new TextEncoder().encode(JSON.stringify({ type, payload })).byteLength;
  if (encodedBytes > 28_000) {
    throw new Error("This record is too large to sync securely. Shorten the text and try again.");
  }
  return true;
}
