import { test } from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
if (!globalThis.crypto?.subtle) globalThis.crypto = webcrypto;
import worker from "../worker.js";

const PROJECT_ID = "project-two-904b3";
const IDENTITY_HASH_SECRET = "project-two-test-secret-that-is-at-least-32-characters"; 
const DEVICE_ID = "123e4567-e89b-42d3-a456-426614174001";
const encoder = new TextEncoder();
const toBase64Url = value => Buffer.from(value).toString("base64url");
const inviteId = "A".repeat(43);
const inviteProof = "b".repeat(64);
const pairId = "123e4567-e89b-42d3-a456-426614174000";
const keyEnvelope = {
  version: 1,
  salt: "A".repeat(22),
  iv: "B".repeat(16),
  ciphertext: "C".repeat(64)
};

const keys = await crypto.subtle.generateKey({
  name: "RSASSA-PKCS1-v1_5",
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: "SHA-256"
}, true, ["sign", "verify"]);
const jwk = await crypto.subtle.exportKey("jwk", keys.publicKey);
jwk.kid = "project-two-invitation-test-key";
jwk.use = "sig";
jwk.alg = "RS256";

async function makeToken(uid, emailOverride = null) {
  const now = Math.floor(Date.now() / 1000);
  const tokenEmail = emailOverride || (uid === "recipient-uid" ? "recipient@example.com" : uid === "sender-uid" ? "sender@example.com" : "other@example.com");
  const header = toBase64Url(JSON.stringify({
    alg: "RS256",
    typ: "JWT",
    kid: jwk.kid
  }));
  const payload = toBase64Url(JSON.stringify({
    aud: PROJECT_ID,
    iss: "https://securetoken.google.com/" + PROJECT_ID,
    sub: uid,
    email: tokenEmail,
    email_verified: true,
    firebase: { sign_in_provider: "google.com" },
    iat: now - 10,
    exp: now + 3600,
    auth_time: now - 20
  }));
  const input = header + "." + payload;
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    keys.privateKey,
    encoder.encode(input)
  );
  return input + "." + toBase64Url(signature);
}

async function recipientHash(invite, email) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(invite + ":" + email));
  return Buffer.from(digest).toString("hex");
}

async function identityHash(email, kind = "email") {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(IDENTITY_HASH_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const value = kind === "email"
    ? "project-two:email:v1:" + email.trim().toLowerCase()
    : "project-two:browser:v1:" + email.toLowerCase();
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)));
  return Array.from(signature, byte => byte.toString(16).padStart(2, "0")).join("");
}

function makeDb(row, otherPair = null) {
  return {
    prepare(sql) {
      if (sql.includes("FROM invitations")) {
        assert.match(sql, /INNER JOIN pairs/);
        assert.match(sql, /pairs\.pair_id/);
        assert.match(sql, /invitations\.key_envelope/);
        return {
          bind(...values) {
            assert.equal(values.length, 2);
            return { first: async () => row };
          }
        };
      }
      assert.match(sql, /FROM pairs/);
      return {
        bind(...values) {
          assert.equal(values.length, 6);
          return { first: async () => otherPair };
        }
      };
    }
  };
}

async function runAs(uid, url, body, DB, method = "POST", emailOverride = null, deviceId = DEVICE_ID) {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async urlValue => {
    assert.match(String(urlValue), /securetoken@system\.gserviceaccount\.com/);
    return new Response(JSON.stringify({ keys: [jwk] }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  try {
    const token = await makeToken(uid, emailOverride);
    const response = await worker.fetch(new Request(url, {
      method,
      headers: {
        authorization: "Bearer " + token,
        "content-type": "application/json",
        "x-tw-device-id": deviceId,
        origin: "https://project-two-preview.pages.dev"
      },
      ...(method === "GET" || method === "DELETE" ? {} : { body: JSON.stringify(body) })
    }), { DB, FIREBASE_PROJECT_ID: PROJECT_ID, IDENTITY_HASH_SECRET });
    return { status: response.status, body: await response.json() };
  } finally {
    globalThis.fetch = previousFetch;
  }
}

async function checkAs(uid, row, otherPair = null, emailOverride = null) {
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    assert.match(String(url), /securetoken@system\.gserviceaccount\.com/);
    return new Response(JSON.stringify({ keys: [jwk] }), {
      status: 200,
      headers: { "content-type": "application/json" }
    });
  };
  try {
    const token = await makeToken(uid, emailOverride);
    const response = await worker.fetch(new Request(
      "https://project-two-api.twoworlds.workers.dev/v1/invitations/check",
      {
        method: "POST",
        headers: {
          authorization: "Bearer " + token,
          "content-type": "application/json",
          "x-tw-device-id": DEVICE_ID,
          origin: "https://project-two-preview.pages.dev"
        },
        body: JSON.stringify({ inviteId, inviteProof })
      }
    ), {
      DB: makeDb(row, otherPair),
      FIREBASE_PROJECT_ID: PROJECT_ID,
      IDENTITY_HASH_SECRET
    });
    return { status: response.status, body: await response.json() };
  } finally {
    globalThis.fetch = previousFetch;
  }
}

test("new invitations are link-only and do not store a recipient email", async () => {
  const statements = [];
  const DB = {
    prepare(sql) {
      return {
        bind(...values) {
          assert.equal(values.length, (sql.match(/\?/g) || []).length, sql);
          const statement = { sql, values };
          statements.push(statement);
          return statement;
        }
      };
    },
    async batch(batchStatements) {
      assert.equal(batchStatements.length, 3);
      return [
        { results: [{ count: 1 }] },
        { meta: { changes: 1 } },
        { meta: { changes: 1 } }
      ];
    }
  };
  const result = await runAs("sender-uid",
    "https://project-two-api.twoworlds.workers.dev/v1/invitations",
    { pairId, inviteId, inviteProofHash: inviteProof, keyEnvelope },
    DB
  );
  assert.equal(result.status, 201);
  const insert = statements[2];
  assert.match(insert.sql, /invite_proof_hash/);
  assert.doesNotMatch(insert.sql, /recipient_email_hash/);
  assert.equal(insert.values.length, 9);
  const pairInsert = statements[1];
  assert.match(pairInsert.sql, /owner_email_hash/);
  assert.match(pairInsert.sql, /owner_device_hash/);
  assert.equal(pairInsert.values[2], await identityHash("sender@example.com"));
  assert.equal(pairInsert.values[3], await identityHash(DEVICE_ID, "device"));
  assert.equal(pairInsert.values.includes("sender@example.com"), false);
  assert.equal(insert.values.includes("recipient@example.com"), false);
});


test("an account with an existing live space can create another invitation", async () => {
  const statements = [];
  const DB = {
    prepare(sql) {
      return {
        bind(...values) {
          const statement = { sql, values };
          statements.push(statement);
          return statement;
        }
      };
    },
    async batch(batchStatements) {
      assert.equal(batchStatements.length, 3);
      assert.doesNotMatch(batchStatements[1].sql, /NOT EXISTS/);
      return [
        { results: [{ count: 2 }] },
        { meta: { changes: 1 } },
        { meta: { changes: 1 } }
      ];
    }
  };
  const result = await runAs("sender-uid",
    "https://project-two-api.twoworlds.workers.dev/v1/invitations",
    { pairId, inviteId, inviteProofHash: inviteProof, keyEnvelope },
    DB
  );
  assert.equal(result.status, 201);
  assert.equal(result.body.pairId, pairId);
  assert.equal(statements[1].values.length, 6);
});

test("redemption allows link-only invitations and preserves legacy email binding", async () => {
  const statements = [];
  const DB = {
    prepare(sql) {
      return {
        bind(...values) {
          assert.equal(values.length, (sql.match(/\?/g) || []).length, sql);
          const statement = { sql, values };
          statements.push(statement);
          return statement;
        }
      };
    },
    async batch(batchStatements) {
      assert.equal(batchStatements.length, 3);
      return [
        { results: [{ count: 1 }] },
        { meta: { changes: 1 } },
        { results: [{
          pair_id: pairId,
          owner_uid: "sender-uid",
          key_envelope: JSON.stringify(keyEnvelope),
          expires_at: Date.now() + 60_000
        }] }
      ];
    }
  };
  const result = await runAs("recipient-uid",
    "https://project-two-api.twoworlds.workers.dev/v1/invitations/redeem",
    { inviteId, inviteProof },
    DB
  );
  assert.equal(result.status, 200);
  assert.equal(result.body.pairId, pairId);
  assert.match(statements[1].sql, /recipient_email_hash IS NULL OR recipient_email_hash = \?/);
  assert.doesNotMatch(statements[1].sql, /NOT EXISTS/);
  assert.equal(statements[1].values.length, 12);
  assert.equal(statements[1].values[8], await recipientHash(inviteId, "recipient@example.com"));
  assert.equal(statements[1].values[1], await identityHash("recipient@example.com"));
  assert.equal(statements[1].values[2], await identityHash(DEVICE_ID, "device"));
});


test("redemption succeeds when the recipient already has another live space", async () => {
  const statements = [];
  const DB = {
    prepare(sql) {
      return {
        bind(...values) {
          const statement = { sql, values };
          statements.push(statement);
          return statement;
        }
      };
    },
    async batch(batchStatements) {
      assert.equal(batchStatements.length, 3);
      return [
        { results: [{ count: 2 }] },
        { meta: { changes: 1 } },
        { results: [{
          pair_id: pairId,
          owner_uid: "sender-uid",
          key_envelope: JSON.stringify(keyEnvelope),
          expires_at: Date.now() + 60_000
        }] }
      ];
    }
  };
  const result = await runAs("recipient-uid",
    "https://project-two-api.twoworlds.workers.dev/v1/invitations/redeem",
    { inviteId, inviteProof },
    DB
  );
  assert.equal(result.status, 200);
  assert.equal(result.body.pairId, pairId);
  assert.doesNotMatch(statements[1].sql, /NOT EXISTS/);
  assert.equal(statements[1].values.length, 12);
});

test("invitation check rejects the sender account before the join screen", async () => {
  const result = await checkAs("sender-uid", {
    owner_uid: "sender-uid",
    partner_uid: null,
    status: "pending",
    consumed_at: null,
    expires_at: Date.now() + 60_000
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { valid: false, reason: "same_account" });
});

test("invitation check allows a different recipient account", async () => {
  const result = await checkAs("recipient-uid", {
    pair_id: pairId,
    owner_uid: "sender-uid",
    partner_uid: null,
    status: "pending",
    consumed_at: null,
    expires_at: Date.now() + 60_000,
    recipient_email_hash: await recipientHash(inviteId, "recipient@example.com"),
    key_envelope: JSON.stringify(keyEnvelope)
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { valid: true, pairId, keyEnvelope });
});


test("invitation check rejects a second UID with the same verified email", async () => {
  const result = await checkAs("other-uid", {
    pair_id: pairId,
    owner_uid: "sender-uid",
    partner_uid: null,
    owner_email_hash: await identityHash("sender@example.com"),
    status: "pending",
    consumed_at: null,
    expires_at: Date.now() + 60_000,
    recipient_email_hash: null,
    key_envelope: JSON.stringify(keyEnvelope)
  }, null, "sender@example.com");
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { valid: false, reason: "same_email" });
});

test("invitation check allows an account already participating in another space", async () => {
  const result = await checkAs("other-uid", {
    pair_id: pairId,
    owner_uid: "sender-uid",
    partner_uid: null,
    status: "pending",
    consumed_at: null,
    expires_at: Date.now() + 60_000,
    recipient_email_hash: null,
    key_envelope: JSON.stringify(keyEnvelope)
  }, { pair_id: "another-space", owner_uid: "other-uid", partner_uid: null });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { valid: true, pairId, keyEnvelope });
});

test("invitation check offers the existing space to an account that already joined", async () => {
  const result = await checkAs("recipient-uid", {
    owner_uid: "sender-uid",
    partner_uid: "recipient-uid",
    status: "active",
    consumed_at: Date.now(),
    expires_at: Date.now() + 60_000
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { valid: false, alreadyMember: true });
});

test("invitation check allows any different Google account for a link-only invitation", async () => {
  const result = await checkAs("other-uid", {
    pair_id: pairId,
    owner_uid: "sender-uid",
    partner_uid: null,
    status: "pending",
    consumed_at: null,
    expires_at: Date.now() + 60_000,
    recipient_email_hash: null,
    key_envelope: JSON.stringify(keyEnvelope)
  });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { valid: true, pairId, keyEnvelope });
});

test("invitation check rejects a different verified Google email", async () => {
  const result = await checkAs("other-uid", {
    pair_id: pairId,
    owner_uid: "sender-uid",
    partner_uid: null,
    status: "pending",
    consumed_at: null,
    expires_at: Date.now() + 60_000,
    recipient_email_hash: await recipientHash(inviteId, "recipient@example.com"),
    key_envelope: JSON.stringify(keyEnvelope)
  });
  assert.deepEqual(result.body, { valid: false, reason: "wrong_recipient" });
});

test("invitation check rejects expired and consumed invitations for non-members", async () => {
  const expired = await checkAs("other-uid", {
    owner_uid: "sender-uid",
    partner_uid: null,
    status: "pending",
    consumed_at: null,
    expires_at: Date.now() - 1
  });
  assert.deepEqual(expired.body, { valid: false, reason: "unavailable" });

  const consumed = await checkAs("other-uid", {
    owner_uid: "sender-uid",
    partner_uid: "recipient-uid",
    status: "active",
    consumed_at: Date.now(),
    expires_at: Date.now() + 60_000
  });
  assert.deepEqual(consumed.body, { valid: false, reason: "unavailable" });
});


test("an owner can revoke an unused pending invitation", async () => {
  const statements = [];
  const DB = {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            sql,
            values,
            first: async () => {
              assert.match(sql, /FROM pairs/);
              assert.deepEqual(values, [pairId, "sender-uid"]);
              return { pair_id: pairId };
            }
          };
        }
      };
    },
    async batch(batchStatements) {
      statements.push(...batchStatements);
      assert.equal(batchStatements.length, 3);
      assert.match(batchStatements[0].sql, /DELETE FROM invitations/);
      assert.match(batchStatements[1].sql, /DELETE FROM pair_key_backups/);
      assert.match(batchStatements[2].sql, /DELETE FROM pairs/);
      return [
        { meta: { changes: 1 } },
        { meta: { changes: 0 } },
        { meta: { changes: 1 } }
      ];
    }
  };
  const result = await runAs(
    "sender-uid",
    "https://project-two-api.twoworlds.workers.dev/v1/pairs/" + pairId + "/invitation",
    null,
    DB,
    "DELETE"
  );
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { revoked: true });
  assert.equal(statements.length, 3);
});

test("an active diary cannot be removed through pending invitation cancellation", async () => {
  const DB = {
    prepare(sql) {
      return {
        bind() {
          return { first: async () => null };
        }
      };
    },
    async batch() {
      assert.fail("The cancellation batch must not run for an active diary.");
    }
  };
  const result = await runAs(
    "sender-uid",
    "https://project-two-api.twoworlds.workers.dev/v1/pairs/" + pairId + "/invitation",
    null,
    DB,
    "DELETE"
  );
  assert.equal(result.status, 404);
  assert.match(result.body.error, /Pending invitation not found or already accepted/);
});


test("active pair members can read a compact record revision without downloading encrypted entries", async () => {
  const queries = [];
  const DB = {
    prepare(sql) {
      return {
        bind(...values) {
          return {
            sql,
            values,
            first: async () => {
              queries.push(sql);
              if (/SELECT pair_id FROM pairs/.test(sql)) return { pair_id: pairId };
              if (/SELECT record_revision FROM pairs/.test(sql)) return { record_revision: 17 };
              assert.fail("Unexpected D1 lookup: " + sql);
            }
          };
        }
      };
    }
  };
  const result = await runAs(
    "sender-uid",
    "https://project-two-api.twoworlds.workers.dev/v1/pairs/" + pairId + "/entries?summary=1",
    null,
    DB,
    "GET"
  );
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { revision: 17 });
  assert.ok(queries.some(sql => /record_revision/.test(sql)));
  assert.ok(!queries.some(sql => /FROM entries/.test(sql)));
});


test("either member can delete only the selected private space", async () => {
  for (const uid of ["sender-uid", "recipient-uid"]) {
    const batches = [];
    const DB = {
      prepare(sql) {
        return {
          bind(...values) {
            return {
              sql,
              values,
              first: async () => {
                assert.match(sql, /SELECT pair_id FROM pairs/);
                assert.deepEqual(values, [pairId, uid, uid]);
                return { pair_id: pairId };
              }
            };
          }
        };
      },
      async batch(statements) {
        batches.push(statements);
        assert.equal(statements.length, 7);
        return [
          { meta: { changes: 0 } },
          { meta: { changes: 2 } },
          { meta: { changes: 1 } },
          { meta: { changes: 1 } },
          { meta: { changes: 0 } },
          { meta: { changes: 1 } },
          { meta: { changes: 1 } }
        ];
      }
    };
    const result = await runAs(uid,
      "https://project-two-api.twoworlds.workers.dev/v1/pairs/" + pairId + "/deletion/delete",
      {},
      DB
    );
    assert.equal(result.status, 200);
    assert.deepEqual(result.body, { deleted: true });
    const statements = batches[0];
    for (const table of ["pair_deletion_confirmations", "entries", "media", "invitations", "pair_deletions", "pair_key_backups"]) {
      const statement = statements.find(item => item.sql.includes("DELETE FROM " + table));
      assert.ok(statement, "deletion includes " + table);
      assert.ok(statement.sql.includes("pair_id = ?"));
      assert.equal(statement.values[0], pairId);
      assert.match(statement.sql, /owner_uid = \? OR partner_uid = \?/);
    }
    assert.match(statements[6].sql, /DELETE FROM pairs WHERE pair_id = \?/);
    assert.deepEqual(statements[6].values, [pairId, uid, uid]);
  }
});


test("photo listing supports a bounded cursor and a compact sync revision", async () => {
  const rows = Array.from({ length: 41 }, (_, index) => ({
    media_id: `123e4567-e89b-42d3-a456-${String(index + 1).padStart(12, "0")}`,
    author_uid: "sender-uid",
    created_at: 1000 - index,
    byte_length: 128
  }));
  const queries = [];
  const DB = {
    prepare(sql) {
      if (sql.includes("FROM pairs")) {
        return { bind: (...values) => ({
          first: async () => {
            assert.deepEqual(values, [pairId, "sender-uid", "sender-uid"]);
            return { pair_id: pairId };
          }
        }) };
      }
      if (sql.includes("COUNT(*) AS count")) {
        return { bind: (...values) => ({
          first: async () => {
            assert.deepEqual(values, [pairId]);
            return { count: 41, latest: 1000 };
          }
        }) };
      }
      assert.match(sql, /FROM media/);
      return { bind: (...values) => ({
        all: async () => {
          queries.push({ sql, values });
          return { results: sql.includes("created_at <")
            ? [rows[40]]
            : rows };
        }
      }) };
    }
  };

  const summary = await runAs("sender-uid",
    "https://project-two-api.twoworlds.dev/v1/pairs/" + pairId + "/media?summary=1",
    {}, DB, "GET");
  assert.equal(summary.status, 200);
  assert.deepEqual(summary.body, { revision: "41:1000" });

  const first = await runAs("sender-uid",
    "https://project-two-api.twoworlds.dev/v1/pairs/" + pairId + "/media",
    {}, DB, "GET");
  assert.equal(first.status, 200);
  assert.equal(first.body.photos.length, 40);
  assert.equal(first.body.nextCursor, "961:" + rows[39].media_id);

  const second = await runAs("sender-uid",
    "https://project-two-api.twoworlds.dev/v1/pairs/" + pairId + "/media?before=" +
      encodeURIComponent(first.body.nextCursor),
    {}, DB, "GET");
  assert.equal(second.status, 200);
  assert.deepEqual(second.body.photos, [rows[40]]);
  assert.equal(second.body.nextCursor, null);
  assert.match(queries[1].sql, /created_at < \? OR \(created_at = \? AND media_id < \?\)/);
});

test("photo and diary write endpoints enforce per-user hourly limits", async () => {
  const envelope = {
    version: 1,
    salt: "A".repeat(22),
    iv: "B".repeat(16),
    ciphertext: "C".repeat(64)
  };
  for (const scenario of [
    { path: "/media", action: "media_upload", count: 41, body: envelope,
      message: "Photo upload limit reached. Try again later." },
    { path: "/entries", action: "entry_create", count: 121, body: envelope,
      message: "Diary save limit reached. Try again later." }
  ]) {
    const DB = {
      prepare(sql) {
        if (sql.includes("FROM pairs")) {
          return { bind: (...values) => ({
            first: async () => {
              assert.deepEqual(values, [pairId, "sender-uid", "sender-uid"]);
              return { pair_id: pairId };
            }
          }) };
        }
        return { bind: (...values) => ({ sql, values }) };
      },
      async batch(statements) {
        assert.ok(statements.length >= 2);
        assert.match(statements[0].sql, /INSERT INTO rate_limits/);
        assert.ok(statements[0].values.includes(scenario.action));
        const insert = statements.find(statement => /INSERT INTO (media|entries)/.test(statement.sql));
        assert.ok(insert);
        return [
          { results: [{ count: scenario.count }] },
          { meta: { changes: 0 } },
          { meta: { changes: 0 } }
        ].slice(0, statements.length);
      }
    };
    const result = await runAs("sender-uid",
      "https://project-two-api.twoworlds.dev/v1/pairs/" + pairId + scenario.path,
      scenario.body, DB);
    assert.equal(result.status, 429);
    assert.equal(result.body.error, scenario.message);
  }
});
