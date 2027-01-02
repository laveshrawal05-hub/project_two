import { test } from "node:test";
import assert from "node:assert/strict";
import { validateKeyBackupEnvelope } from "../worker.js";

const pairId = "123e4567-e89b-42d3-a456-426614174000";
const validBackup = {
  format: "project-two-key-backup",
  version: 1,
  pairId,
  kdf: "PBKDF2-SHA-256",
  iterations: 310_000,
  salt: "A".repeat(22),
  iv: "B".repeat(16),
  ciphertext: "C".repeat(64)
};

test("accepts only a complete encrypted key backup for the requested pair", () => {
  assert.equal(validateKeyBackupEnvelope(validBackup, pairId), true);
  assert.equal(validateKeyBackupEnvelope(validBackup), true);
  assert.equal(validateKeyBackupEnvelope({ ...validBackup, pairId: "123e4567-e89b-42d3-a456-426614174001" }, pairId), false);
});

test("rejects encrypted diary exports and malformed or extended backup objects", () => {
  assert.equal(validateKeyBackupEnvelope({
    format: "project-two-encrypted-export",
    version: 1,
    pairId
  }), false);
  assert.equal(validateKeyBackupEnvelope({ ...validBackup, extra: "not permitted" }, pairId), false);
  assert.equal(validateKeyBackupEnvelope({ ...validBackup, iterations: 1000 }, pairId), false);
  assert.equal(validateKeyBackupEnvelope({ ...validBackup, ciphertext: "C".repeat(63) }, pairId), false);
  assert.equal(validateKeyBackupEnvelope(null, pairId), false);
  assert.equal(validateKeyBackupEnvelope([], pairId), false);
});
