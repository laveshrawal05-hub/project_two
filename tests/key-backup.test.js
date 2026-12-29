import { test } from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
if (!globalThis.crypto) globalThis.crypto = webcrypto;
if (!globalThis.btoa) globalThis.btoa = value => Buffer.from(value, "binary").toString("base64");
if (!globalThis.atob) globalThis.atob = value => Buffer.from(value, "base64").toString("binary");

import { createEncryptedKeyBackup, restoreEncryptedKeyBackup } from "../src/key-backup.js";
import { generatePairSecret } from "../src/crypto.js";

test("encrypted key backup restores the exact pair secret for its pair", async () => {
  const pairId = "123e4567-e89b-42d3-a456-426614174000";
  const pairSecret = generatePairSecret();
  const passphrase = "correct horse battery staple";
  const backup = await createEncryptedKeyBackup(pairId, pairSecret, passphrase);
  assert.equal(backup.includes(pairSecret), false);
  const restored = await restoreEncryptedKeyBackup(backup, passphrase, pairId);
  assert.deepEqual(restored, { pairId, pairSecret });
});

test("encrypted key backup rejects wrong passphrase, tampering and wrong pair", async () => {
  const pairId = "123e4567-e89b-42d3-a456-426614174000";
  const backup = await createEncryptedKeyBackup(pairId, generatePairSecret(), "correct horse battery staple");
  await assert.rejects(restoreEncryptedKeyBackup(backup, "incorrect horse battery staple"));
  await assert.rejects(restoreEncryptedKeyBackup(backup, "correct horse battery staple", "another-pair"));
  const changed = JSON.parse(backup);
  changed.ciphertext = (changed.ciphertext[0] === "A" ? "B" : "A") + changed.ciphertext.slice(1);
  await assert.rejects(restoreEncryptedKeyBackup(JSON.stringify(changed), "correct horse battery staple"));
});

test("recovery backup enforces a strong passphrase and strict file structure", async () => {
  const pairId = "123e4567-e89b-42d3-a456-426614174000";
  await assert.rejects(createEncryptedKeyBackup(pairId, generatePairSecret(), "short"));
  const backup = await createEncryptedKeyBackup(pairId, generatePairSecret(), "correct horse battery staple");
  const changed = JSON.parse(backup);
  changed.extra = "not allowed";
  await assert.rejects(restoreEncryptedKeyBackup(JSON.stringify(changed), "correct horse battery staple"));
});
