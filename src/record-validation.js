const MAX_TEXT_LENGTH = 20_000;
const ALLOWED_FIELDS = {
  diary: new Set(["title", "body"]),
  chat: new Set(["body"])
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
    if (typeof value !== "string" || value.length > MAX_TEXT_LENGTH) {
      throw new Error(`Invalid private field: ${key}`);
    }
    if (!value.trim()) throw new Error(`Private field ${key} cannot be empty.`);
  }
  return true;
}
