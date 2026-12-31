import { test } from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import {
  generateInviteToken,
  generateInviteId,
  deriveInviteProof,
  deriveInviteProofHash,
  encryptPairSecretForInvite,
  decryptPairSecretFromInvite
} from "../src/invitations.js";
import { generatePairSecret } from "../src/crypto.js";

test("invite secret and public invitation ID are independent 256-bit values", () => {
  const secret = generateInviteToken();
  const id = generateInviteId();
  assert.match(secret, /^[A-Za-z0-9_-]{43}$/);
  assert.match(id, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(secret, id);
});

test("pair secret can be transferred only with the invite token and correct pair context", async () => {
  const pairId = "123e4567-e89b-42d3-a456-426614174000";
  const pairSecret = generatePairSecret();
  const inviteToken = generateInviteToken();
  const envelope = await encryptPairSecretForInvite(pairSecret, inviteToken, pairId);
  assert.equal(JSON.stringify(envelope).includes(pairSecret), false);
  assert.equal(await decryptPairSecretFromInvite(envelope, inviteToken, pairId), pairSecret);
  await assert.rejects(decryptPairSecretFromInvite(envelope, generateInviteToken(), pairId));
  await assert.rejects(decryptPairSecretFromInvite(envelope, inviteToken, "123e4567-e89b-42d3-a456-426614174001"));
  const tampered = { ...envelope, ciphertext: (envelope.ciphertext[0] === "A" ? "B" : "A") + envelope.ciphertext.slice(1) };
  await assert.rejects(decryptPairSecretFromInvite(tampered, inviteToken, pairId));
});

test("invitation proof is one-way, stable, and bound to the fragment secret", async () => {
  const first = generateInviteToken();
  const second = generateInviteToken();
  const proof = await deriveInviteProof(first);
  const proofHash = await deriveInviteProofHash(first);
  assert.match(proof, /^[a-f0-9]{64}$/);
  assert.match(proofHash, /^[a-f0-9]{64}$/);
  assert.notEqual(proof, proofHash);
  assert.equal(await deriveInviteProof(first), proof);
  assert.notEqual(await deriveInviteProof(second), proof);
});
