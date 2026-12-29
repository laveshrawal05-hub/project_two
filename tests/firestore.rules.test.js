import { readFile } from "node:fs/promises";
import { before, after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds
} from "@firebase/rules-unit-testing";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  serverTimestamp
} from "firebase/firestore";

const PROJECT_ID = "demo-project-two";
let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: await readFile(new URL("../firestore.rules", import.meta.url), "utf8")
    }
  });
});

after(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "pairs", "pair-alpha"), {
      ownerUid: "owner-1",
      partnerUid: "partner-1",
      status: "active",
      inviteToken: "do-not-use-this-as-a-real-token-1234567890",
      createdAt: new Date()
    });
  });
});

function signedIn(uid) {
  return testEnv.authenticatedContext(uid).firestore();
}

function encryptedEntry(authorUid = "owner-1") {
  return {
    version: 1,
    salt: "c2FsdA",
    iv: "aXY",
    ciphertext: "Y2lwaGVydGV4dA",
    authorUid,
    createdAt: serverTimestamp()
  };
}

test("pair members can read their pair and encrypted entries", async () => {
  const owner = signedIn("owner-1");
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "pairs/pair-alpha/entries/entry-1"), {
      version: 1,
      salt: "c2FsdA",
      iv: "aXY",
      ciphertext: "Y2lwaGVydGV4dA",
      authorUid: "owner-1",
      createdAt: new Date()
    });
  });
  await assertSucceeds(getDoc(doc(owner, "pairs/pair-alpha")));
  await assertSucceeds(getDocs(collection(owner, "pairs/pair-alpha/entries")));
  await assertSucceeds(getDoc(doc(signedIn("partner-1"), "pairs/pair-alpha")));
});

test("an unrelated signed-in user cannot read pair data", async () => {
  const outsider = signedIn("outsider-1");
  await assertFails(getDoc(doc(outsider, "pairs/pair-alpha")));
  await assertFails(getDocs(collection(outsider, "pairs/pair-alpha/entries")));
});

test("a pair member can create an encrypted entry with server timestamp", async () => {
  const owner = signedIn("owner-1");
  await assertSucceeds(
    setDoc(doc(owner, "pairs/pair-alpha/entries/new-entry"), encryptedEntry())
  );
});

test("a pair member cannot create plaintext or extra-field entries", async () => {
  const owner = signedIn("owner-1");
  await assertFails(setDoc(doc(owner, "pairs/pair-alpha/entries/plain"), {
    title: "plaintext",
    body: "must never be stored in Firestore",
    authorUid: "owner-1",
    createdAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(owner, "pairs/pair-alpha/entries/extra"), {
    ...encryptedEntry(),
    title: "unexpected plaintext field"
  }));
});

test("a partner cannot impersonate the owner when creating an entry", async () => {
  const partner = signedIn("partner-1");
  await assertFails(
    setDoc(doc(partner, "pairs/pair-alpha/entries/impersonated"), encryptedEntry("owner-1"))
  );
});

test("an unauthenticated user cannot read entries", async () => {
  const anonymous = testEnv.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(anonymous, "pairs/pair-alpha")));
  await assertFails(getDocs(collection(anonymous, "pairs/pair-alpha/entries")));
});
