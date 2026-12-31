import { test } from "node:test";
import assert from "node:assert/strict";
import { webcrypto, generateKeyPairSync, sign } from "node:crypto";
if (!globalThis.crypto) globalThis.crypto = webcrypto;
import { verifyFirebaseIdToken } from "../worker/index.js";

const projectId = "project-two-904b3";
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const publicJwk = publicKey.export({ format: "jwk" });
const jwk = { ...publicJwk, kid: "test-key", use: "sig", alg: "RS256" };
const b64 = value => Buffer.from(JSON.stringify(value)).toString("base64url");

function makeToken(overrides = {}) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64({ alg: "RS256", typ: "JWT", kid: "test-key" });
  const payload = b64({
    aud: projectId,
    iss: "https://securetoken.google.com/" + projectId,
    sub: "firebase-user-123",
    iat: now,
    exp: now + 3600,
    auth_time: now,
    ...overrides
  });
  const unsigned = header + "." + payload;
  const signature = sign("RSA-SHA256", Buffer.from(unsigned), privateKey).toString("base64url");
  return unsigned + "." + signature;
}
const fetchJwks = async () => new Response(JSON.stringify({ keys: [jwk] }), {
  status: 200, headers: { "content-type": "application/json" }
});

test("accepts a correctly signed Firebase ID token with expected project claims", async () => {
  assert.deepEqual(await verifyFirebaseIdToken(makeToken(), projectId, fetchJwks), { uid: "firebase-user-123" });
});

test("rejects invalid signature, wrong audience, wrong issuer and expired tokens", async () => {
  const parts = makeToken().split(".");
  parts[1] = b64({ aud: "another-project", iss: "https://securetoken.google.com/" + projectId, sub: "u", exp: 9999999999, iat: 1, auth_time: 1 });
  await assert.rejects(verifyFirebaseIdToken(parts.join("."), projectId, fetchJwks));
  await assert.rejects(verifyFirebaseIdToken(makeToken({ aud: "another-project" }), projectId, fetchJwks));
  await assert.rejects(verifyFirebaseIdToken(makeToken({ iss: "https://wrong.example" }), projectId, fetchJwks));
  await assert.rejects(verifyFirebaseIdToken(makeToken({ exp: 1 }), projectId, fetchJwks));
});
