import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { before, after, beforeEach, test } from "node:test";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { doc, setDoc } from "firebase/firestore";
import { ref, uploadString, getBytes, deleteObject } from "firebase/storage";

const PROJECT_ID = "demo-project-two";
let testEnv;

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: await readFile(new URL("../firestore.rules", import.meta.url), "utf8") },
    storage: { rules: await readFile(new URL("../storage.rules", import.meta.url), "utf8") }
  });
});

after(async () => { await testEnv.cleanup(); });

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.clearStorage();
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "pairs", "pair-alpha"), {
      ownerUid: "owner-1",
      partnerUid: "partner-1",
      status: "active",
      createdAt: new Date()
    });
  });
});

function storageRef(uid, path) {
  return ref(testEnv.authenticatedContext(uid).storage(), path);
}

test("both active members can upload and read opaque encrypted objects", async () => {
  const path = "pairs/pair-alpha/photo.bin";
  const ownerRef = storageRef("owner-1", path);
  await assertSucceeds(uploadString(ownerRef, "opaque-ciphertext", "raw", {
    contentType: "application/octet-stream"
  }));
  const partnerBytes = await assertSucceeds(getBytes(storageRef("partner-1", path)));
  assert.equal(new TextDecoder().decode(partnerBytes), "opaque-ciphertext");
});

test("outsiders and unauthenticated users cannot read or write pair objects", async () => {
  const path = "pairs/pair-alpha/outsider.bin";
  const ownerRef = storageRef("owner-1", path);
  await assertSucceeds(uploadString(ownerRef, "opaque-ciphertext", "raw", {
    contentType: "application/octet-stream"
  }));
  await assertFails(getBytes(storageRef("outsider-1", path)));
  await assertFails(getBytes(ref(testEnv.unauthenticatedContext().storage(), path)));
  await assertFails(uploadString(storageRef("outsider-1", "pairs/pair-alpha/intrusion.bin"),
    "nope", "raw", { contentType: "application/octet-stream" }));
  await assertFails(deleteObject(storageRef("outsider-1", path)));
});

test("invalid content types and empty objects are rejected", async () => {
  await assertFails(uploadString(storageRef("owner-1", "pairs/pair-alpha/plain.txt"),
    "plaintext", "raw", { contentType: "text/plain" }));
  await assertFails(uploadString(storageRef("owner-1", "pairs/pair-alpha/empty.bin"),
    "", "raw", { contentType: "application/octet-stream" }));
});

test("inactive or malformed pairs cannot authorize Storage access", async () => {
  await testEnv.withSecurityRulesDisabled(async context => {
    await setDoc(doc(context.firestore(), "pairs", "inactive-pair"), {
      ownerUid: "owner-1", partnerUid: "partner-1", status: "pending", createdAt: new Date()
    });
    await setDoc(doc(context.firestore(), "pairs", "duplicate-pair"), {
      ownerUid: "owner-1", partnerUid: "owner-1", status: "active", createdAt: new Date()
    });
  });
  await assertFails(uploadString(storageRef("owner-1", "pairs/inactive-pair/file.bin"),
    "opaque", "raw", { contentType: "application/octet-stream" }));
  await assertFails(uploadString(storageRef("owner-1", "pairs/duplicate-pair/file.bin"),
    "opaque", "raw", { contentType: "application/octet-stream" }));
});

test("objects outside the pair namespace are denied", async () => {
  await assertFails(uploadString(storageRef("owner-1", "public/file.bin"),
    "opaque", "raw", { contentType: "application/octet-stream" }));
});
