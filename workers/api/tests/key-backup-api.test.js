import { test } from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
if (!globalThis.crypto?.subtle) globalThis.crypto = webcrypto;
import worker from "../worker.js";

const PROJECT_ID = "project-two-904b3";
const IDENTITY_HASH_SECRET = "project-two-test-secret-that-is-at-least-32-characters";
const pairId = "123e4567-e89b-42d3-a456-426614174000";
const encoder = new TextEncoder();
const toBase64Url = value => Buffer.from(value).toString("base64url");
const backups = new Map();

const keys = await crypto.subtle.generateKey({
  name: "RSASSA-PKCS1-v1_5",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: "SHA-256"
}, true, ["sign", "verify"]);
const jwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
jwk.kid = "project-two-key-backup-test-key";
jwk.use = "sig";
jwk.alg = "RS256";

async function makeToken(uid) {
  const now = Math.floor(Date.now() / 1000);
  const header = toBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT", kid: jwk.kid }));
  const payload = toBase64Url(JSON.stringify({
    aud: PROJECT_ID,
    iss: "https://securetoken.google.com/" + PROJECT_ID,
    sub: uid,
    email: uid + "@example.com",
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
    iat: now - 10,
    exp: now + 3600,
    auth_time: now - 20
  }));
  const input = header + "." + payload;
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5", keys.privateKey, encoder.encode(input)
  );
  return input + "." + toBase64Url(signature);
}

function makeDb() {
  return {
    prepare(sql) {
      if (sql.includes("FROM pairs WHERE pair_id = ?")) {
        return {
          bind(...values) {
            return {
              first: async () => {
                assert.deepEqual(values.slice(0, 1), [pairId]);
                const uid = values[1];
                if (uid !== "owner-uid" && uid !== "partner-uid") return null;
                return {
                  pair_id: pairId,
                  owner_uid: "owner-uid",
                  partner_uid: "partner-uid",
                  status: "active"
                };
              }
            };
          }
        };
      }
      if (sql.includes("FROM pair_key_backups")) {
        return {
          bind(...values) {
            return {
              first: async () => backups.get(values[0] + ":" + values[1]) || null
            };
          }
        };
      }
      if (sql.includes("INSERT INTO pair_key_backups")) {
        return {
          bind(...values) {
            return {
              run: async () => {
                backups.set(values[0] + ":" + values[1], {
                  backup_json: values[2],
                  updated_at: values[3]
                });
                return { meta: { changes: 1 } };
              }
            };
          }
        };
      }
      throw new Error("Unexpected SQL in key-backup test: " + sql);
    }
  };
}

async function runAs(uid, method, body = undefined) {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.match(String(url), /securetoken@system.gserviceaccount.com/);
    return new Response(JSON.stringify({ keys: [jwk] }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  try {
    const token = await makeToken(uid);
    const response = await worker.fetch(new Request(
      "https://project-two-api.twoworlds.workers.dev/v1/pairs/" + pairId + "/key-backup",
      {
        method,
        headers: {
          authorization: "Bearer " + token,
          "content-type": "application/json",
          origin: "https://laveshrawal05-hub.github.io"
        },
        ...(method === "GET" ? {} : { body: JSON.stringify(body) })
      }
    ), { DB: makeDb(), FIREBASE_PROJECT_ID: PROJECT_ID, IDENTITY_HASH_SECRET });
    return { status: response.status, body: await response.json() };
  } finally {
    globalThis.fetch = previousFetch;
  }
}

function backup(phraseLabel) {
  return {
    format: "project-two-key-backup",
    version: 1,
    pairId,
    kdf: "PBKDF2-SHA-256",
    iterations: 310_000,
    salt: phraseLabel.repeat(22).slice(0, 22),
    iv: phraseLabel.repeat(16).slice(0, 16),
    ciphertext: phraseLabel.repeat(64).slice(0, 64)
  };
}

test("each member can save and fetch only their own encrypted key backup", async () => {
  backups.clear();
  const ownerBackup = backup("A");
  const savedOwner = await runAs("owner-uid", "PUT", ownerBackup);
  assert.equal(savedOwner.status, 200);
  assert.equal(savedOwner.body.saved, true);

  const fetchedOwner = await runAs("owner-uid", "GET");
  assert.equal(fetchedOwner.status, 200);
  assert.deepEqual(fetchedOwner.body.backup, ownerBackup);

  const partnerBeforeSave = await runAs("partner-uid", "GET");
  assert.equal(partnerBeforeSave.status, 200);
  assert.equal(partnerBeforeSave.body.backup, null);

  const partnerBackup = backup("B");
  const savedPartner = await runAs("partner-uid", "PUT", partnerBackup);
  assert.equal(savedPartner.status, 200);
  const fetchedPartner = await runAs("partner-uid", "GET");
  assert.deepEqual(fetchedPartner.body.backup, partnerBackup);

  const ownerStillOwnsBackup = await runAs("owner-uid", "GET");
  assert.deepEqual(ownerStillOwnsBackup.body.backup, ownerBackup);
});

test("non-members and invalid or mismatched backups cannot access or overwrite backups", async () => {
  backups.clear();
  const denied = await runAs("stranger-uid", "GET");
  assert.equal(denied.status, 404);

  const invalidFormat = await runAs("owner-uid", "PUT", {
    format: "project-two-encrypted-export",
    version: 1,
    pairId
  });
  assert.equal(invalidFormat.status, 400);

  const wrongPair = await runAs("owner-uid", "PUT", {
    ...backup("C"),
    pairId: "123e4567-e89b-42d3-a456-426614174001"
  });
  assert.equal(wrongPair.status, 400);
});
