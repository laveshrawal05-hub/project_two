import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const projectId = "demo-project-two";
const apiBase = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
const apiKey = "fake-api-key";

async function authRequest(method, body) {
  const response = await fetch(apiBase + "/" + method + "?key=" + apiKey, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const result = await response.json();
  return { status: response.status, body: result };
}

test("Firebase Auth emulator creates, verifies, signs in and resets an email account", async () => {
  const email = "project-two-" + randomUUID() + "@example.test";
  const password = "Local-Only-Test-Password-2026!";

  const created = await authRequest("accounts:signUp", {
    email,
    password,
    returnSecureToken: true
  });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  assert.ok(created.body.localId);
  assert.ok(created.body.idToken);
  assert.equal(created.body.email, email);
  assert.equal(created.body.emailVerified, false);

  const signedIn = await authRequest("accounts:signInWithPassword", {
    email,
    password,
    returnSecureToken: true
  });
  assert.equal(signedIn.status, 200, JSON.stringify(signedIn.body));
  assert.equal(signedIn.body.localId, created.body.localId);

  const verification = await authRequest("accounts:sendOobCode", {
    requestType: "VERIFY_EMAIL",
    idToken: created.body.idToken
  });
  assert.equal(verification.status, 200, JSON.stringify(verification.body));
  assert.equal(verification.body.email, email);

  const reset = await authRequest("accounts:sendOobCode", {
    requestType: "PASSWORD_RESET",
    email
  });
  assert.equal(reset.status, 200, JSON.stringify(reset.body));
  assert.equal(reset.body.email, email);

  const invalidPassword = await authRequest("accounts:signInWithPassword", {
    email,
    password: "not-the-test-password",
    returnSecureToken: true
  });
  assert.equal(invalidPassword.status, 400);
});
