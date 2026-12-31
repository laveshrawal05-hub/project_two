import { readFile } from "node:fs/promises";
import { before, after, beforeEach, test } from "node:test";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, serverTimestamp } from "firebase/firestore";

const PROJECT_ID = "demo-project-two";
let testEnv;
before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: await readFile(new URL("../firestore.rules", import.meta.url), "utf8") }
  });
});
after(async () => { await testEnv.cleanup(); });
beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async context => {
    const db = context.firestore();
    await setDoc(doc(db, "pairs", "pair-alpha"), {
      ownerUid: "owner-1", partnerUid: "partner-1", status: "active", createdAt: new Date()
    });
    await setDoc(doc(db, "pairs/pair-alpha/entries/entry-1"), {
      version: 1, salt: "AAAAAAAAAAAAAAAAAAAAAA", iv: "AAAAAAAAAAAAAAAA",
      ciphertext: "AAAAAAAAAAAAAAAAAAAAAA", authorUid: "owner-1", createdAt: new Date()
    });
  });
});
function signedIn(uid) { return testEnv.authenticatedContext(uid).firestore(); }
function encryptedEntry(authorUid = "owner-1") {
  return { version: 1, salt: "AAAAAAAAAAAAAAAAAAAAAA", iv: "AAAAAAAAAAAAAAAA",
    ciphertext: "AAAAAAAAAAAAAAAAAAAAAA", authorUid, createdAt: serverTimestamp() };
}
test("both active pair members can read the pair and entries", async () => {
  const owner = signedIn("owner-1"), partner = signedIn("partner-1");
  await assertSucceeds(getDoc(doc(owner, "pairs/pair-alpha")));
  await assertSucceeds(getDocs(collection(owner, "pairs/pair-alpha/entries")));
  await assertSucceeds(getDoc(doc(partner, "pairs/pair-alpha")));
  await assertSucceeds(getDoc(doc(partner, "pairs/pair-alpha/entries/entry-1")));
});
test("outsiders and unauthenticated users cannot read pair data", async () => {
  const outsider = signedIn("outsider-1"), anonymous = testEnv.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(outsider, "pairs/pair-alpha")));
  await assertFails(getDocs(collection(outsider, "pairs/pair-alpha/entries")));
  await assertFails(getDoc(doc(anonymous, "pairs/pair-alpha")));
  await assertFails(getDoc(doc(anonymous, "pairs/pair-alpha/entries/entry-1")));
});
test("clients cannot create, activate, or mutate pair membership", async () => {
  const owner = signedIn("owner-1"), partner = signedIn("partner-1");
  await assertFails(setDoc(doc(owner, "pairs/new-pair"), {
    ownerUid: "owner-1", partnerUid: null, status: "pending", createdAt: serverTimestamp()
  }));
  await assertFails(updateDoc(doc(owner, "pairs/pair-alpha"), { partnerUid: "outsider-1" }));
  await assertFails(updateDoc(doc(partner, "pairs/pair-alpha"), { partnerUid: "outsider-1" }));
  await assertFails(deleteDoc(doc(owner, "pairs/pair-alpha")));
});
test("a member can create a correctly shaped encrypted envelope", async () => {
  await assertSucceeds(setDoc(doc(signedIn("owner-1"), "pairs/pair-alpha/entries/new-entry"), encryptedEntry()));
});
test("plaintext, malformed envelopes, and extra fields are rejected", async () => {
  const owner = signedIn("owner-1");
  await assertFails(setDoc(doc(owner, "pairs/pair-alpha/entries/plain"), {
    title: "plaintext", body: "not encrypted", authorUid: "owner-1", createdAt: serverTimestamp()
  }));
  await assertFails(setDoc(doc(owner, "pairs/pair-alpha/entries/bad-salt"), { ...encryptedEntry(), salt: "short" }));
  await assertFails(setDoc(doc(owner, "pairs/pair-alpha/entries/extra"), { ...encryptedEntry(), title: "plaintext" }));
  await assertFails(setDoc(doc(owner, "pairs/pair-alpha/entries/wrong-version"), { ...encryptedEntry(), version: 2 }));
});
test("a partner cannot impersonate the other author", async () => {
  await assertFails(setDoc(doc(signedIn("partner-1"), "pairs/pair-alpha/entries/impersonated"), encryptedEntry("owner-1")));
});
test("only the author can edit or delete their own entry", async () => {
  const partner = signedIn("partner-1"), owner = signedIn("owner-1");
  await assertFails(updateDoc(doc(partner, "pairs/pair-alpha/entries/entry-1"), { ciphertext: "BBBBBBBBBBBBBBBBBBBBBB" }));
  await assertFails(deleteDoc(doc(partner, "pairs/pair-alpha/entries/entry-1")));
  await assertSucceeds(updateDoc(doc(owner, "pairs/pair-alpha/entries/entry-1"), {
    version: 1, salt: "BBBBBBBBBBBBBBBBBBBBBB", iv: "BBBBBBBBBBBBBBBB",
    ciphertext: "BBBBBBBBBBBBBBBBBBBBBB", authorUid: "owner-1", createdAt: serverTimestamp()
  }));
});
test("a pair with duplicate participant IDs is not a valid membership", async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "pairs/broken-pair"), {
      ownerUid: "owner-1", partnerUid: "owner-1", status: "active", createdAt: new Date()
    });
  });
  await assertFails(getDoc(doc(signedIn("owner-1"), "pairs/broken-pair")));
});
