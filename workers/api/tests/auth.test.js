import { test } from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import worker, { verifyFirebaseIdToken } from "../worker.js";

if (!globalThis.crypto?.subtle) globalThis.crypto = webcrypto;

const PROJECT_ID = "project-two-904b3";
const encoder = new TextEncoder();
const toBase64Url = value => Buffer.from(value).toString("base64url");

async function makeKeyPair() {
  const pair = await crypto.subtle.generateKey({
    name: "RSASSA-PKCS1-v1_5",
    modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]),
    hash: "SHA-256"
  }, true, ["sign", "verify"]);
  const jwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  jwk.kid = "project-two-test-key";
  jwk.use = "sig";
  jwk.alg = "RS256";
  return { ...pair, jwk };
}

async function makeToken(privateKey, claims, header = {}) {
  const encodedHeader = toBase64Url(JSON.stringify({
    alg: "RS256",
    typ: "JWT",
    kid: "project-two-test-key",
    ...header
  }));
  const encodedClaims = toBase64Url(JSON.stringify(claims));
  const signingInput = encodedHeader + "." + encodedClaims;
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    encoder.encode(signingInput)
  );
  return signingInput + "." + toBase64Url(signature);
}

function validClaims(overrides = {}) {
  const now = Math.floor(Date.now() / 1000);
  return {
    aud: PROJECT_ID,
    iss: "https://securetoken.google.com/" + PROJECT_ID,
    sub: "test-user-123",
    iat: now - 30,
    exp: now + 3600,
    auth_time: now - 60,
    firebase: { sign_in_provider: "google.com" },
    ...overrides
  };
}

function keyFetcher(jwk) {
  return async () => new Response(JSON.stringify({ keys: [jwk] }), {
    status: 200,
    headers: {
      "content-type": "application/json",
      "cache-control": "public, max-age=300"
    }
  });
}

test("allows this project's immutable Pages preview origin and rejects unrelated origins", async () => {
  const allowedOrigin = "https://b617d0ed.project-two-preview.pages.dev";
  const allowed = await worker.fetch(new Request("https://project-two-api.twoworlds.workers.dev/v1/invitations", {
    method: "OPTIONS",
    headers: {
      Origin: allowedOrigin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization,content-type"
    }
  }), {});
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("access-control-allow-origin"), allowedOrigin);
  assert.match(allowed.headers.get("access-control-allow-methods"), /POST/);
  assert.match(allowed.headers.get("access-control-allow-methods"), /PUT/);

  const rejected = await worker.fetch(new Request("https://project-two-api.twoworlds.workers.dev/v1/invitations", {
    method: "OPTIONS",
    headers: { Origin: "https://evil-preview.pages.dev" }
  }), {});
  assert.equal(rejected.status, 403);
  assert.equal(rejected.headers.get("access-control-allow-origin"), null);
});

test("accepts a correctly signed Firebase ID token for this project", async () => {
  const keys = await makeKeyPair();
  const token = await makeToken(keys.privateKey, validClaims());
  const identity = await verifyFirebaseIdToken(token, PROJECT_ID, keyFetcher(keys.jwk));
  assert.deepEqual(identity, { uid: "test-user-123", email: null, emailVerified: false, signInProvider: "google.com" });
});

test("rejects expired Firebase ID tokens without an expiry grace period", async () => {
  const keys = await makeKeyPair();
  const token = await makeToken(keys.privateKey, validClaims({
    exp: Math.floor(Date.now() / 1000) - 1
  }));
  await assert.rejects(
    verifyFirebaseIdToken(token, PROJECT_ID, keyFetcher(keys.jwk)),
    /Invalid Firebase token claims/
  );
});

test("rejects tokens issued for another Firebase project", async () => {
  const keys = await makeKeyPair();
  const token = await makeToken(keys.privateKey, validClaims({ aud: "another-project" }));
  await assert.rejects(
    verifyFirebaseIdToken(token, PROJECT_ID, keyFetcher(keys.jwk)),
    /Invalid Firebase token claims/
  );
});

test("rejects a token with a forged signature", async () => {
  const trusted = await makeKeyPair();
  const attacker = await makeKeyPair();
  const token = await makeToken(attacker.privateKey, validClaims());
  await assert.rejects(
    verifyFirebaseIdToken(token, PROJECT_ID, keyFetcher(trusted.jwk)),
    /Invalid bearer token signature/
  );
});

test("rejects malformed and non-RS256 bearer tokens", async () => {
  await assert.rejects(verifyFirebaseIdToken("not-a-jwt", PROJECT_ID), /Malformed bearer token/);
  const parts = [
    toBase64Url(JSON.stringify({ alg: "HS256", kid: "x" })),
    toBase64Url(JSON.stringify(validClaims())),
    "AA"
  ];
  await assert.rejects(
    verifyFirebaseIdToken(parts.join("."), PROJECT_ID),
    /Unsupported token signature/
  );
});
