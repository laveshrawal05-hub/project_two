import { test } from "node:test";
import assert from "node:assert/strict";
import { validateMediaEnvelope } from "../worker/index.js";
import { preparePhoto } from "../src/media.js";

test("media envelope accepts only bounded encrypted photo payloads", () => {
  const valid = {
    version: 1,
    salt: "A".repeat(22),
    iv: "B".repeat(16),
    ciphertext: "C".repeat(64)
  };
  assert.equal(validateMediaEnvelope(valid), true);
  assert.equal(validateMediaEnvelope({ ...valid, plaintext: "private" }), false);
  assert.equal(validateMediaEnvelope({ ...valid, version: 2 }), false);
  assert.equal(validateMediaEnvelope({ ...valid, salt: "short" }), false);
  assert.equal(validateMediaEnvelope({ ...valid, ciphertext: "C".repeat(1_400_001) }), false);
  assert.equal(validateMediaEnvelope(null), false);
});

test("photo preprocessing rejects non-image input before any network request", async () => {
  const invalid = new Blob(["not an image"], { type: "text/plain" });
  await assert.rejects(preparePhoto(invalid), /valid image file/i);
});
