import { test } from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { generatePairSecret, encryptJson, decryptJson, encryptBytes, decryptBytes } from "../src/crypto.js";
if (!globalThis.crypto) globalThis.crypto = webcrypto;
if (!globalThis.btoa) globalThis.btoa = value => Buffer.from(value, "binary").toString("base64");
if (!globalThis.atob) globalThis.atob = value => Buffer.from(value, "base64").toString("binary");

test("pair secret is 256 bits and JSON round-trips", async () => {
  const secret = generatePairSecret();
  assert.equal(Buffer.from(secret.replace(/-/g, "+").replace(/_/g, "/"), "base64").length, 32);
  const original = { title: "Our first memory", body: "A private note ♡", date: "2026-12-29" };
  const encrypted = await encryptJson(original, secret, "pair-123");
  assert.deepEqual(await decryptJson(encrypted, secret, "pair-123"), original);
  assert.equal(JSON.stringify(encrypted).includes(original.body), false);
});
test("wrong pair ID and modified ciphertext fail authentication", async () => {
  const secret = generatePairSecret();
  const encrypted = await encryptJson({ body: "private" }, secret, "pair-123");
  await assert.rejects(decryptJson(encrypted, secret, "another-pair"));
  const tampered = { ...encrypted, ciphertext: (encrypted.ciphertext.startsWith("A") ? "B" : "A") + encrypted.ciphertext.slice(1) };
  await assert.rejects(decryptJson(tampered, secret, "pair-123"));
});
test("invalid or low-entropy pair secrets are rejected", async () => {
  await assert.rejects(encryptJson({ body: "x" }, "password123", "pair-123"));
});

test("non-extractable HKDF CryptoKey can encrypt and decrypt JSON", async () => {
  const secret = generatePairSecret();
  const raw = Buffer.from(secret.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  const key = await crypto.subtle.importKey("raw", raw, "HKDF", false, ["deriveKey"]);
  assert.equal(key.extractable, false);
  const encrypted = await encryptJson({ body: "stored as CryptoKey" }, key, "pair-crypto-key");
  assert.deepEqual(await decryptJson(encrypted, key, "pair-crypto-key"), { body: "stored as CryptoKey" });
});

test("binary photo encryption round-trips and rejects wrong pair context", async () => {
  const secret = generatePairSecret();
  const original = webcrypto.getRandomValues(new Uint8Array(64 * 1024));
  const encrypted = await encryptBytes(original, secret, "pair-photo-test");
  assert.notEqual(encrypted.ciphertext, Buffer.from(original).toString("base64url"));
  assert.deepEqual(await decryptBytes(encrypted, secret, "pair-photo-test"), original);
  await assert.rejects(decryptBytes(encrypted, secret, "another-pair"));
});
