import { test } from "node:test";
import assert from "node:assert/strict";
import { validatePrivatePayload } from "../src/record-validation.js";

test("accepts diary and chat payloads with only their allowed fields", () => {
  assert.equal(validatePrivatePayload("diary", { title: "First memory", body: "A private note" }), true);
  assert.equal(validatePrivatePayload("diary", { title: "", body: "A message without a title" }), true);
  assert.equal(validatePrivatePayload("chat", { body: "Hello" }), true);
  assert.equal(validatePrivatePayload("profile", { displayName: "Ashu" }), true);
});

test("rejects plaintext metadata injection and unexpected fields", () => {
  assert.throws(() => validatePrivatePayload("diary", {
    title: "Memory", body: "Private", authorUid: "attacker", pairSecret: "leak"
  }));
  assert.throws(() => validatePrivatePayload("chat", { body: "Hi", admin: true }));
  assert.throws(() => validatePrivatePayload("profile", { displayName: " " }));
  assert.throws(() => validatePrivatePayload("profile", { displayName: "x".repeat(41) }));
});

test("rejects empty, oversized, malformed and unsupported payloads", () => {
  assert.throws(() => validatePrivatePayload("diary", { title: "", body: " " }));
  assert.throws(() => validatePrivatePayload("chat", { body: "x".repeat(20_001) }));
  assert.throws(() => validatePrivatePayload("chat", ["not", "an", "object"]));
  assert.throws(() => validatePrivatePayload("photo", { body: "not supported yet" }));
});

test("rejects total UTF-8 payloads that would exceed the encrypted D1 record limit", () => {
  assert.throws(
    () => validatePrivatePayload("diary", { title: "A".repeat(15_000), body: "x".repeat(15_000) }),
    /too large to sync securely/
  );
  assert.throws(
    () => validatePrivatePayload("chat", { body: "🙂".repeat(7_100) }),
    /too large to sync securely/
  );
});
