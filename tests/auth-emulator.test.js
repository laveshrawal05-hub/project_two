import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const projectId = "demo-project-two";
const apiBase = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1";
const emulatorBase = "http://127.0.0.1:9099";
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

async function getOobCode(email, requestType) {
  const response = await fetch(
    emulatorBase + "/emulator/v1/projects/" + projectId + "/oobCodes"
  );
  assert.equal(response.status, 200);
  const result = await response.json();
  const code = (result.oobCodes || []).find(item =>
    item.email === email && item.requestType === requestType
  );
  assert.ok(code?.oobCode, "missing " + requestType + " action code for " + email);
  return code.oobCode;
}

test("Firebase Auth emulator creates, verifies, signs in and resets an email account", async () => {
  const email = "project-two-" + randomUUID() + "@example.test";
  const initialPassword = "Local-Only-Test-Password-2026!";
  const resetPassword = "Local-Only-Reset-Password-2026!";

  const created = await authRequest("accounts:signUp", {
    email,
    password: initialPassword,
    returnSecureToken: true
  });
  assert.equal(created.status, 200, JSON.stringify(created.body));
  assert.ok(created.body.localId);
  assert.ok(created.body.idToken);
  assert.equal(created.body.email, email);
  const initialLookup = await authRequest("accounts:lookup", { idToken: created.body.idToken });
  assert.equal(initialLookup.status, 200, JSON.stringify(initialLookup.body));
  assert.equal(initialLookup.body.users?.[0]?.emailVerified, false);

  const signedIn = await authRequest("accounts:signInWithPassword", {
    email,
    password: initialPassword,
    returnSecureToken: true
  });
  assert.equal(signedIn.status, 200, JSON.stringify(signedIn.body));
  assert.equal(signedIn.body.localId, created.body.localId);

  const verificationRequest = await authRequest("accounts:sendOobCode", {
    requestType: "VERIFY_EMAIL",
    idToken: created.body.idToken
  });
  assert.equal(verificationRequest.status, 200, JSON.stringify(verificationRequest.body));
  assert.equal(verificationRequest.body.email, email);

  const verificationCode = await getOobCode(email, "VERIFY_EMAIL");
  const verified = await authRequest("accounts:update", { oobCode: verificationCode });
  assert.equal(verified.status, 200, JSON.stringify(verified.body));
  assert.equal(verified.body.email, email);
  const verifiedLookup = await authRequest("accounts:lookup", { idToken: verified.body.idToken });
  assert.equal(verifiedLookup.status, 200, JSON.stringify(verifiedLookup.body));
  assert.equal(verifiedLookup.body.users?.[0]?.emailVerified, true);

  const verifiedSignIn = await authRequest("accounts:signInWithPassword", {
    email,
    password: initialPassword,
    returnSecureToken: true
  });
  assert.equal(verifiedSignIn.status, 200, JSON.stringify(verifiedSignIn.body));
  const verifiedSignInLookup = await authRequest("accounts:lookup", { idToken: verifiedSignIn.body.idToken });
  assert.equal(verifiedSignInLookup.body.users?.[0]?.emailVerified, true);

  const resetRequest = await authRequest("accounts:sendOobCode", {
    requestType: "PASSWORD_RESET",
    email
  });
  assert.equal(resetRequest.status, 200, JSON.stringify(resetRequest.body));
  assert.equal(resetRequest.body.email, email);

  const resetCode = await getOobCode(email, "PASSWORD_RESET");
  const reset = await authRequest("accounts:resetPassword", {
    oobCode: resetCode,
    newPassword: resetPassword
  });
  assert.equal(reset.status, 200, JSON.stringify(reset.body));
  assert.equal(reset.body.email, email);

  const signedInAfterReset = await authRequest("accounts:signInWithPassword", {
    email,
    password: resetPassword,
    returnSecureToken: true
  });
  assert.equal(signedInAfterReset.status, 200, JSON.stringify(signedInAfterReset.body));
  assert.equal(signedInAfterReset.body.localId, created.body.localId);

  const oldPasswordRejected = await authRequest("accounts:signInWithPassword", {
    email,
    password: initialPassword,
    returnSecureToken: true
  });
  assert.equal(oldPasswordRejected.status, 400);
});
